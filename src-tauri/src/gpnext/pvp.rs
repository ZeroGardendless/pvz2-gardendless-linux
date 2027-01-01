//! PvP desktop bridge. The packaged upstream views own presentation; requests and
//! session tokens stay in the native process. Passwords are never persisted.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{collections::BTreeMap, fs, sync::Mutex};
use tauri::{Emitter, Manager, WebviewWindow};

#[derive(Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Account {
    token: String,
    display_name: String,
    avatar: usize,
}
#[derive(Default)]
pub struct PvpState {
    storage: Mutex<()>,
}
fn arg<'a>(args: &'a Value, key: &str) -> &'a str {
    args[key].as_str().unwrap_or("")
}
fn accounts(app: &tauri::AppHandle) -> Result<BTreeMap<String, Account>, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("pvp/accounts.json");
    match fs::read(&path) {
        Ok(bytes) if bytes.len() <= 1024 * 1024 => {
            serde_json::from_slice(&bytes).map_err(|_| "Invalid PvP session store".into())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(BTreeMap::new()),
        _ => Err("Cannot read PvP session store".into()),
    }
}
fn update_account(
    app: &tauri::AppHandle,
    name: &str,
    value: Option<Account>,
) -> Result<(), String> {
    let state = app.state::<PvpState>();
    let _guard = state.storage.lock().unwrap();
    let mut records = accounts(app)?;
    if let Some(value) = value {
        records.insert(name.into(), value);
    } else {
        records.remove(name);
    }
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("pvp");
    fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    let temp = directory.join("accounts.json.tmp");
    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    use std::io::Write;
    let mut file = options.open(&temp).map_err(|e| e.to_string())?;
    file.write_all(&serde_json::to_vec(&records).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    file.sync_all().map_err(|e| e.to_string())?;
    fs::rename(temp, directory.join("accounts.json")).map_err(|e| e.to_string())
}
use super::pvp_transport::request;
fn changed(app: &tauri::AppHandle, value: Value) {
    let _ = app.emit_to("main", "pvp-auth-changed", value);
}
fn authenticated(app: &tauri::AppHandle, name: &str) -> Result<Account, String> {
    accounts(app)?
        .remove(name)
        .filter(|a| !a.token.is_empty())
        .ok_or("NO_CREDENTIAL".into())
}
fn game_action(app: &tauri::AppHandle, action: &str, args: &Value) -> Result<Value, String> {
    let name = arg(args, "username");
    if action == "accounts" {
        return Ok(json!(accounts(app)?.into_iter().map(|(username,a)|json!({"username":username,"account":username,"displayName":a.display_name})).collect::<Vec<_>>()));
    }
    if action == "logout" {
        update_account(app, name, None)?;
        changed(
            app,
            json!({"action":"logout","username":name,"loggedOut":true}),
        );
        return Ok(json!({"ok":true}));
    }
    let account = authenticated(app, name)?;
    let (method, route, body) = match action {
        "me" | "card" => ("GET", "/player/me", Value::Null),
        "profile" => ("GET", "/pvp/profile", Value::Null),
        "formation" => (
            "POST",
            "/pvp/formation",
            json!({"formation":args["formation"],"version":args["version"]}),
        ),
        "neighbors" => ("GET", "/pvp/neighbors", Value::Null),
        "leaderboard" => ("GET", "/pvp/leaderboard?limit=20&lang=en", Value::Null),
        "streetLeaderboard" => ("GET", "/pvp/street-leaderboard", Value::Null),
        "street" => ("GET", "/pvp/street", Value::Null),
        "move" => ("POST", "/pvp/move", json!({})),
        "attack" => ("POST", "/pvp/attack", json!({"defender":args["defender"]})),
        "logs" => ("GET", "/pvp/defense-log", Value::Null),
        "avatar" => ("POST", "/player/avatar", json!({"avatar":args["avatar"]})),
        _ => return Err("Unknown PvP operation".into()),
    };
    let response = request(method, route, body, &account.token)?;
    if action == "card" {
        if response["ok"] != true {
            return Ok(response);
        }
        let data = response.get("data").unwrap_or(&response);
        return Ok(
            json!({"ok":true,"avatar":data["avatar"],"coins":data["coins"],"display_name":data["display_name"],"displayName":data["display_name"]}),
        );
    }
    if matches!(action, "street" | "move" | "avatar") {
        return Ok(response);
    }
    let response = if matches!(
        action,
        "neighbors" | "leaderboard" | "streetLeaderboard" | "logs" | "formation"
    ) && response["data"].is_object()
    {
        let payload = &response["data"];
        if ["neighbors", "list", "log", "version"]
            .iter()
            .any(|key| payload.get(key).is_some())
        {
            payload.clone()
        } else {
            response
        }
    } else {
        response
    };
    Ok(game_response(response))
}
fn game_response(body: Value) -> Value {
    // The engine expects IPC success around the original server JSON. Profile
    // uses result.data.data; neighbors/attack use result.data.neighbors/ok.
    if body["ok"] == false {
        body
    } else {
        json!({"ok":true,"data":body})
    }
}
#[tauri::command]
pub async fn pvp_game(
    window: WebviewWindow,
    app: tauri::AppHandle,
    action: String,
    args: Value,
) -> Result<Value, String> {
    super::require_game(&window)?;
    tauri::async_runtime::spawn_blocking(move || game_action(&app, &action, &args))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn pvp_auth(
    window: WebviewWindow,
    app: tauri::AppHandle,
    action: String,
    args: Value,
) -> Result<Value, String> {
    super::require_game(&window)?;
    if action == "context" {
        let name = arg(&args, "username");
        let a = accounts(&app)?.remove(name).unwrap_or_default();
        return Ok(
            json!({"account":name,"hasToken":!a.token.is_empty(),"displayName":a.display_name,"avatar":a.avatar}),
        );
    }
    if action == "audio" {
        let _ = app.emit_to("main", "pvp-audio", args);
        return Ok(Value::Null);
    }
    tauri::async_runtime::spawn_blocking(move||{
        let name=arg(&args,"username");
        match action.as_str(){
            "login"|"register"=>{
                if !(2..=32).contains(&name.len()) || !(6..=256).contains(&arg(&args,"password").len()){return Ok(json!({"ok":false,"code":"INVALID_INPUT"}));}
                if action=="register"{let value=request("POST","/register",json!({"username":name,"password":args["password"],"display_name":args["displayName"]}),"")?;if value["ok"]!=true{return Ok(value);}}
                let mut value=request("POST","/login",json!({"username":name,"password":args["password"]}),"")?;
                if value["ok"]==true{
                    let token=value["token"].as_str().or_else(||value["data"]["token"].as_str()).ok_or("Login response has no session token")?.to_owned();
                    let a=Account{token,display_name:value["display_name"].as_str().unwrap_or(name).into(),avatar:value["avatar"].as_u64().unwrap_or(0) as usize};
                    update_account(&app,name,Some(a))?;
                    value.as_object_mut().unwrap().remove("token");value.as_object_mut().unwrap().remove("data");
                }Ok(value)
            },
            "enter"=>{let a=authenticated(&app,name)?;let me=request("GET","/player/me",Value::Null,&a.token)?;if me["ok"]!=true{return Ok(me);}
 let value=json!({"ok":true,"action":"login","username":name,"account":name,"displayName":a.display_name});changed(&app,value.clone());Ok(value)},
            "getAvatar"=>Ok(json!(authenticated(&app,name)?.avatar)),
            "setAvatar"=>{let value=game_action(&app,"avatar",&args)?;if value["ok"]==true{let mut a=authenticated(&app,name)?;a.avatar=args["avatar"].as_u64().unwrap_or(0) as usize;update_account(&app,name,Some(a))?;}Ok(value)},
            "logout"|"street"|"move"=>game_action(&app,&action,&args),
            "rename"=>{let mut a=authenticated(&app,name)?;let value=request("POST","/player/name",json!({"display_name":args["displayName"]}),&a.token)?;if value["ok"]==true{a.display_name=arg(&args,"displayName").into();update_account(&app,name,Some(a))?;}Ok(value)},
            // Destructive cloud actions and account recovery need a verified server
            // contract. Never approximate deletion or silently remove local bindings.
            _=>Ok(json!({"ok":false,"code":"UNSUPPORTED_OPERATION","error":"This account operation is not available in this build."})),
        }
    }).await.map_err(|e|e.to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn engine_keeps_the_server_payload_envelope() {
        let profile = game_response(json!({"ok":true,"data":{"version":3}}));
        assert_eq!(profile["data"]["data"]["version"], 3);
        let neighbors = game_response(json!({"neighbors":[{"username":"fixture"}]}));
        assert_eq!(neighbors["data"]["neighbors"][0]["username"], "fixture");
        let failure = json!({"ok":false,"code":"NO_FORMATION"});
        assert_eq!(game_response(failure.clone()), failure);
    }
    #[test]
    fn missing_arguments_do_not_panic() {
        assert_eq!(arg(&Value::Null, "username"), "");
    }
}
