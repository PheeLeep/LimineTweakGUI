// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/

mod config_file;
mod enrollment;
mod media;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            config_file::find_configs,
            config_file::unlock_config,
            config_file::read_config,
            config_file::write_config,
            media::index_images,
            media::read_image,
            enrollment::inspect_enrollment,
            enrollment::reenroll_config,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
