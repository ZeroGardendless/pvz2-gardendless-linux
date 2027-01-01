// Public PvP transport. Reuse connections without replaying account changes or
// attacks. No account credentials or request bodies are written to diagnostics.
use reqwest::blocking::Client;
use serde_json::{json, Value};
use std::{error::Error, io::Read, sync::OnceLock, time::Duration};

fn client() -> Result<&'static Client, String> {
    static CLIENT: OnceLock<Result<Client, String>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            Client::builder()
                .connect_timeout(Duration::from_secs(10))
                .timeout(Duration::from_secs(25))
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .map_err(|error| error.to_string())
        })
        .as_ref()
        .map_err(Clone::clone)
}

fn connection_error(error: reqwest::Error) -> String {
    let timeout = error.is_timeout();
    let error = error.without_url();
    let mut details = error.to_string();
    let mut source = error.source();
    while let Some(cause) = source {
        details.push_str(": ");
        details.push_str(&cause.to_string());
        source = cause.source();
    }
    eprintln!("[PvP transport] {details}");
    let details = details.to_ascii_lowercase();
    if timeout {
        "The PvP server took too long to respond. Please retry.".into()
    } else if details.contains("dns") || details.contains("lookup address") {
        "The PvP server address could not be resolved. Check your connection and retry.".into()
    } else if details.contains("certificate") || details.contains("tls") {
        "A secure connection to PvP could not be established. Check your system clock and certificates.".into()
    } else {
        "Could not connect to the PvP server. Check your connection and retry.".into()
    }
}

pub(super) fn request(
    method: &str,
    route: &str,
    body: Value,
    token: &str,
) -> Result<Value, String> {
    let client = client()?;
    let mut request = client.request(
        method.parse().map_err(|_| "Invalid request method")?,
        format!("https://nangarden.xyz/pvp-api{route}"),
    );
    if !token.is_empty() {
        request = request.bearer_auth(token);
    }
    if method != "GET" {
        request = request.json(&body);
    }
    // No automatic POST retries: a timed-out attack or move may already have
    // been accepted by the server.
    let response = request.send().map_err(connection_error)?;
    let status = response.status();
    let mut bytes = Vec::new();
    response
        .take(2 * 1024 * 1024 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "The PvP response was interrupted. Please retry.")?;
    if bytes.len() > 2 * 1024 * 1024 {
        return Err("PvP response is too large".into());
    }
    let mut value: Value = serde_json::from_slice(&bytes).map_err(|_| {
        format!("PvP returned an unreadable response (HTTP {status}). Please retry later.")
    })?;
    if !value.is_object() {
        return Err("Invalid PvP response format".into());
    }
    if !status.is_success() && value.get("status").is_none() {
        // The account view uses HTTP 429 to honor the server's cooldown.
        value["status"] = json!(status.as_u16());
    }
    if value.get("ok").is_none() {
        value["ok"] = json!(status.is_success() && value.get("error").is_none());
    }
    Ok(value)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn client_connections_are_reused() {
        assert!(std::ptr::eq(client().unwrap(), client().unwrap()));
    }
}
