#![windows_subsystem = "windows"]
mod store;
mod tray;
mod account_session;
mod microsoft_auth;
mod rooms;
mod updater;
mod storage_tools;
mod servers;
mod network;
mod minecraft;
mod content;
mod curseforge;
mod skins;
mod loaders;
mod sharing;
mod diagnostics;
mod links;
mod sources;
mod launcher_import;
mod local_content;
mod crash;
mod yggdrasil;
use tauri::Manager;
fn main() {
    tauri::Builder::default().setup(|app| {
        let portable=std::env::current_exe()?.parent().unwrap_or(std::path::Path::new(".")).join("data");
        let root=if let Some(dir)=std::env::var_os("LUMOS_DATA_DIR"){std::path::PathBuf::from(dir)}else if portable.join("lumos.sqlite3").is_file(){portable}else{app.path().app_data_dir()?};
        app.manage(store::Store::new(root).map_err(std::io::Error::other)?);
        tray::install(app)?;
        if let Some(window)=app.get_webview_window("main"){
            if let Some(monitor)=window.current_monitor()?{
                let area=monitor.work_area();let scale=monitor.scale_factor();
                let available_width=(area.size.width as f64/scale-24.0).max(400.0);
                let available_height=(area.size.height as f64/scale-24.0).max(400.0);
                window.set_min_size(Some(tauri::LogicalSize::new(available_width.min(800.0),available_height.min(640.0))))?;
                window.set_size(tauri::LogicalSize::new(available_width.min(1280.0),available_height.min(820.0)))?;
                window.center()?;
            }
            if std::env::var_os("LUMOS_REVIEW_HIDDEN").is_none(){window.show()?;}
        }
        if std::env::var_os("LUMOS_QA").is_some(){if let Some(window)=app.get_webview_window("main"){window.set_title("Lumos QA — автоматическая проверка")?;}}
        Ok(())
    }).on_window_event(tray::handle_close).invoke_handler(tauri::generate_handler![
        account_session::account_session_get,account_session::account_session_set,account_session::account_session_remove,
        microsoft_auth::ms_auth_start,microsoft_auth::ms_auth_poll,microsoft_auth::remove_profile,
        tray::tray_status,tray::hide_launcher,tray::show_launcher,tray::window_visibility,tray::exit_launcher,
        store::snapshot,store::save_setting,store::create_instance,store::rename_instance,store::delete_instance,store::add_profile,store::open_folder,store::ascii_settings_get,store::ascii_settings_set,
        network::fetch_versions,network::cancel_task,network::get_logs,network::export_logs,
        minecraft::install_instance,minecraft::cancel_install,minecraft::launch_instance,minecraft::kill_instance,minecraft::test_java_network,minecraft::detect_java,minecraft::check_instance_java,minecraft::system_info,minecraft::check_instance,
        curseforge::curseforge_status,curseforge::curseforge_connect,curseforge::curseforge_search,curseforge::curseforge_install,content::search_content,content::plan_content,content::install_content,content::install_datapack,content::installed_content,content::open_project,content::project_detail,content::install_modpack,content::instance_files,content::decorated_files,content::check_content_updates,content::update_all_content,content::toggle_content,content::remove_content,content::list_update_snapshots,content::rollback_update_snapshot,content::project_versions,content::switch_content_version,content::verify_content_integrity,content::fetch_cached_image,
        servers::ping_servers,servers::global_search_items,
        skins::list_skins,skins::import_skin,skins::read_skin,skins::save_skin,skins::export_skin,skins::import_default_skin,skins::apply_skin,skins::connect_skin_service,skins::skin_diagnostics,skins::import_skin_from_url,skins::import_skin_by_nickname,skins::delete_skin,skins::import_cape,skins::list_capes,skins::read_cape,skins::apply_cape,skins::import_wallpaper,skins::read_wallpaper,loaders::loader_versions,
        diagnostics::save_runtime,diagnostics::save_java_profile,diagnostics::read_game_options,diagnostics::save_game_options,diagnostics::copy_instance_options,diagnostics::collect_feedback_bundle,diagnostics::mod_conflicts,diagnostics::clear_memory_override,diagnostics::adaptive_settings,diagnostics::apply_adaptive,diagnostics::audit_instance,diagnostics::crash_doctor,diagnostics::optimize_instance,diagnostics::mod_bisect_status,diagnostics::mod_bisect_start,diagnostics::mod_bisect_step,diagnostics::mod_bisect_reset,
        local_content::import_local_content,local_content::list_worlds,local_content::open_world,local_content::import_world,local_content::backup_world,local_content::list_world_backups,local_content::restore_world_backup,local_content::list_screenshots,local_content::read_screenshot,local_content::open_screenshots_folder,
        links::pending_share_link,links::pending_import_file,links::register_share_protocol,links::create_share_link,links::preview_share_link,links::import_share_link,
        sources::link_preview,sources::link_install,
        launcher_import::scan_launchers,launcher_import::pick_scan_folder,launcher_import::import_launcher_instance,launcher_import::pick_launcher_folder,
        sharing::duplicate_instance,sharing::export_instance,sharing::export_mrpack,sharing::export_server_pack,sharing::import_instance,sharing::import_instance_file,
        rooms::detect_lan_worlds,
        updater::check_for_updates,updater::install_update,
        storage_tools::storage_overview,storage_tools::cleanup_storage,storage_tools::deduplicate_mod_pool,storage_tools::apply_instance_preset,
        crash::analyze_crash,crash::upload_mclogs,crash::playtime_stats
    ]).run(tauri::generate_context!()).expect("Не удалось запустить Lumos Launcher");
}

