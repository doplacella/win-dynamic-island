use super::models::{GmailFetchError, GmailLabelResponse};

pub(super) const GMAIL_INBOX_LABEL_URL: &str =
    "https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX";

pub(super) async fn fetch_gmail_unread_count(
    client: &reqwest::Client,
    access_token: &str,
) -> Result<u32, GmailFetchError> {
    let resp = client
        .get(GMAIL_INBOX_LABEL_URL)
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| GmailFetchError::Other(e.to_string()))?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        let low = body.to_lowercase();
        if status.as_u16() == 403
            && (low.contains("insufficient")
                || low.contains("scope")
                || low.contains("access_token_scope_insufficient"))
        {
            return Err(GmailFetchError::ScopeMissing(
                "Permesso Gmail non concesso: premi Ricollega nell'account Google e abilita la lettura Gmail."
                    .to_string(),
            ));
        }
        if status.as_u16() == 403
            && (low.contains("gmail api has not been used")
                || low.contains("disabled")
                || low.contains("accessnotconfigured"))
        {
            return Err(GmailFetchError::Other(
                "Gmail API non abilitata nel progetto Google Cloud.".to_string(),
            ));
        }
        return Err(GmailFetchError::Other(format!("Errore Gmail ({status})")));
    }

    let label: GmailLabelResponse = resp
        .json()
        .await
        .map_err(|e| GmailFetchError::Other(e.to_string()))?;
    Ok(label
        .messages_unread
        .or(label.threads_unread)
        .unwrap_or(0))
}
