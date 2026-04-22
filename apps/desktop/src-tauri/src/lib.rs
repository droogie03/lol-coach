use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use tauri::Manager;

struct ServiceProcess(Mutex<Option<Child>>);

#[tauri::command]
fn get_service_port() -> u16 {
    7654
}

fn kill_service(state: &ServiceProcess) {
    if let Some(mut child) = state.0.lock().unwrap().take() {
        let _ = child.kill();
        let _ = child.wait();
    }
}

/// Find node.exe — checks PATH first, then common Windows install locations.
fn find_node() -> Option<PathBuf> {
    // 1. try PATH
    if Command::new("node").arg("--version").output().is_ok() {
        return Some(PathBuf::from("node"));
    }

    // 2. common Windows install paths
    let candidates = [
        r"C:\Program Files\nodejs\node.exe",
        r"C:\Program Files (x86)\nodejs\node.exe",
        r"C:\nodejs\node.exe",
    ];

    for path in &candidates {
        let p = PathBuf::from(path);
        if p.exists() {
            return Some(p);
        }
    }

    // 3. %APPDATA%\nvm\current (nvm-windows)
    if let Ok(appdata) = std::env::var("APPDATA") {
        let p = PathBuf::from(&appdata).join("nvm").join("current").join("node.exe");
        if p.exists() {
            return Some(p);
        }
    }

    // 4. %ProgramFiles%\nodejs via env var
    if let Ok(pf) = std::env::var("ProgramFiles") {
        let p = PathBuf::from(&pf).join("nodejs").join("node.exe");
        if p.exists() {
            return Some(p);
        }
    }

    None
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(ServiceProcess(Mutex::new(None)))
        .setup(|app| {
            let service_path = app
                .path()
                .resource_dir()
                .expect("resource dir")
                .join("service")
                .join("dist")
                .join("app")
                .join("server.js");

            if service_path.exists() {
                match find_node() {
                    None => {
                        eprintln!("[tauri] Node.js not found — service will not start. Install Node.js from https://nodejs.org");
                    }
                    Some(node_path) => {
                        match Command::new(&node_path)
                            .arg(&service_path)
                            .env("PORT", "7654")
                            .env("NODE_ENV", "production")
                            .spawn()
                        {
                            Ok(child) => {
                                let state = app.state::<ServiceProcess>();
                                *state.0.lock().unwrap() = Some(child);
                                println!("[tauri] Service started via {}", node_path.display());
                            }
                            Err(e) => {
                                eprintln!("[tauri] Failed to start service: {e}");
                            }
                        }
                    }
                }
            } else {
                println!("[tauri] Service not found at {} — running in dev mode", service_path.display());
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed = event {
                kill_service(&window.state::<ServiceProcess>());
            }
        })
        .invoke_handler(tauri::generate_handler![get_service_port])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
