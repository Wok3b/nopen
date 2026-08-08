use tauri_plugin_sql::{Migration, MigrationKind};

/// The SQLite file, resolved against the OS app-data directory:
///   Windows  %APPDATA%\com.nopen.app\nopen.db
///   Linux    ~/.local/share/com.nopen.app/nopen.db
const DB_URL: &str = "sqlite:nopen.db";

fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "initial schema: pages, search, links, databases",
            sql: include_str!("../migrations/0001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "habit tracking entries",
            sql: include_str!("../migrations/0002_habits.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migrations())
                .build(),
        )
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
