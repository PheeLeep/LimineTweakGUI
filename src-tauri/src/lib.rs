/*
Made closing the window actually quit the program.

Date: August 28, 2026 @ 2:14PM (UTC+8)
Assisted By: Claude Opus 5

HUMAN REVIEW IS REQUIRED!
*/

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
        // Closing the window left the process running: the request arrived and
        // nothing acted on it, so the window stayed and the loop spun on with
        // no way back to it, and the program had to be killed. Destroying the
        // window here puts it back on the path Tauri already handles, which
        // ends the program once the last window is gone.
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                let _ = window.destroy();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
