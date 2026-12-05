use tauri::Manager;

/// Salva um arquivo gerado pelo app (backup, Excel, PDF) na pasta Downloads do usuário.
/// Nunca sobrescreve: se o nome existir, acrescenta " (2)", " (3)"...
#[tauri::command]
fn salvar_em_downloads(app: tauri::AppHandle, nome: String, conteudo: Vec<u8>) -> Result<String, String> {
  // Pasta Downloads do sistema; sem ela (Linux sem XDG configurado), usa ~/Downloads.
  let pasta = match app.path().download_dir() {
    Ok(p) => p,
    Err(_) => app.path().home_dir().map_err(|e| format!("Pasta pessoal não encontrada: {e}"))?.join("Downloads"),
  };
  std::fs::create_dir_all(&pasta).map_err(|e| format!("Não foi possível criar {}: {e}", pasta.display()))?;
  let seguro: String = nome
    .chars()
    .map(|c| if "/\\:*?\"<>|".contains(c) || c.is_control() { '-' } else { c })
    .collect();
  let seguro = if seguro.trim().is_empty() { "arquivo".to_string() } else { seguro };
  let (base, ext) = match seguro.rfind('.') {
    Some(i) if i > 0 => (seguro[..i].to_string(), seguro[i..].to_string()),
    _ => (seguro.clone(), String::new()),
  };
  let mut caminho = pasta.join(&seguro);
  let mut n = 2;
  while caminho.exists() {
    caminho = pasta.join(format!("{base} ({n}){ext}"));
    n += 1;
  }
  std::fs::write(&caminho, conteudo).map_err(|e| format!("Não foi possível gravar o arquivo: {e}"))?;
  Ok(caminho.to_string_lossy().into_owned())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![salvar_em_downloads])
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
    .expect("error while building tauri application");
}
