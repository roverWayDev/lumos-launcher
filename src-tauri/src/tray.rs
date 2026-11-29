use crate::store::{err, Result, Store};
use rusqlite::OptionalExtension;
use std::sync::atomic::Ordering;
use tauri::{Emitter, Manager};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

fn active_work(store:&Store)->bool {
    store.busy.load(Ordering::Acquire) || store.running.lock().map(|games| !games.is_empty()).unwrap_or(true)
}
fn close_hides(configured:bool,active:bool)->bool {configured||active}
fn restore(app:&tauri::AppHandle)->Result<()> {
    let window=app.get_webview_window("main").ok_or("Окно Lumos не найдено")?;
    window.show().map_err(err)?;let _=app.emit("lumos-window-visible",true);window.unminimize().map_err(err)?;window.set_focus().map_err(err)
}
#[tauri::command]
pub fn hide_launcher(app:tauri::AppHandle)->Result<()> {if app.tray_by_id("lumos-main").is_none(){return Err("Значок Lumos в трее недоступен. Окно остаётся открытым.".into())}app.get_webview_window("main").ok_or("Окно Lumos не найдено")?.hide().map_err(err)?;let _=app.emit("lumos-window-visible",false);Ok(())}
#[tauri::command]
pub fn show_launcher(app:tauri::AppHandle)->Result<()> {restore(&app)}
#[tauri::command]
pub fn tray_status(app:tauri::AppHandle)->bool {app.tray_by_id("lumos-main").is_some()}
#[tauri::command]
pub fn window_visibility(app:tauri::AppHandle)->Result<bool> {app.get_webview_window("main").ok_or("Окно Lumos не найдено")?.is_visible().map_err(err)}
#[tauri::command]
pub fn exit_launcher(app:tauri::AppHandle,store:tauri::State<Store>)->Result<()> {
    if active_work(&store){return Err("Завершите игру или отмените текущую операцию перед выходом. Lumos можно оставить в трее.".into())}
    app.exit(0);Ok(())
}
pub fn install(app:&tauri::App)->tauri::Result<()> {
    let show=MenuItem::with_id(app,"show","Показать Lumos",true,None::<&str>)?;
    let exit=MenuItem::with_id(app,"exit","Выйти из Lumos",true,None::<&str>)?;
    let separator=PredefinedMenuItem::separator(app)?;
    let menu=Menu::with_items(app,&[&show,&separator,&exit])?;
    let mut tray=TrayIconBuilder::with_id("lumos-main").tooltip("Lumos — сборки, загрузки и игра").menu(&menu).show_menu_on_left_click(false)
        .on_menu_event(|app,event|match event.id.as_ref(){
            "show"=>{let _=restore(app);},
            "exit"=>{if let Err(message)=exit_launcher(app.clone(),app.state::<Store>()){let _=restore(app);let _=app.emit("lumos-exit-blocked",message);}},
            _=>{}
        })
        .on_tray_icon_event(|tray,event|{if matches!(event,TrayIconEvent::Click{button:MouseButton::Left,button_state:MouseButtonState::Up,..}){let _=restore(tray.app_handle());}});
    if let Some(icon)=app.default_window_icon(){tray=tray.icon(icon.clone());}
    tray.build(app)?;
    Ok(())
}
pub fn handle_close(window:&tauri::Window,event:&tauri::WindowEvent){
    if let tauri::WindowEvent::CloseRequested{api,..}=event {
        let store=window.state::<Store>();
        let configured=store.conn().and_then(|db|db.query_row("SELECT value FROM settings WHERE key='closeToTray'",[],|row|row.get::<_,String>(0)).optional().map_err(err)).ok().flatten().as_deref()==Some("on");
        if close_hides(configured,active_work(&store)){
            api.prevent_close();
            if window.app_handle().tray_by_id("lumos-main").is_none(){let _=window.emit("lumos-exit-blocked","Значок Lumos в трее недоступен. Окно остаётся открытым.");return;}
            match window.hide(){Ok(())=>{let _=window.emit("lumos-window-visible",false);},Err(_)=>{let _=window.emit("lumos-exit-blocked","Не удалось скрыть окно. Попробуйте ещё раз.");}}
        }
    }
}
#[cfg(test)]
mod tests {
 use super::close_hides;
 #[test]
 fn closing_preserves_active_work(){assert!(!close_hides(false,false));assert!(close_hides(true,false));assert!(close_hides(false,true));assert!(close_hides(true,true));}
}
