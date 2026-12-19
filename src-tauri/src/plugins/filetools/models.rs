use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileToolProgressPayload {
    pub tool: String,
    pub current: usize,
    pub total: usize,
    pub file_name: String,
    pub percent: u8,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileToolResult {
    pub processed_count: usize,
    pub failed_count: usize,
    pub output_paths: Vec<String>,
    pub output_dir: Option<String>,
    pub total_before_bytes: u64,
    pub total_after_bytes: u64,
    pub savings_percent: i32,
    pub message: String,
    pub errors: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfInfoPayload {
    pub file_path: String,
    pub page_count: usize,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchRenameOptions {
    pub prefix: String,
    pub suffix: String,
    pub add_date_prefix: bool,
    pub find_text: String,
    pub replace_text: String,
    pub use_numbering: bool,
    pub start_number: u32,
    pub keep_original_name: bool,
}

pub(super) struct PdfImageEntry {
    pub(super) width: u32,
    pub(super) height: u32,
    pub(super) jpeg_bytes: Vec<u8>,
}
