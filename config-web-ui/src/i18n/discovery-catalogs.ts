const messages: Record<string,string[]> = {
  en:['New script settings','These new scripts have configurable fields. Check whether their defaults suit you. Closing this prompt keeps the defaults and enablement choice.','Required values must be filled before this script runs.','Keep defaults','Open settings'],
  'zh-CN':['新脚本配置','这些新脚本带有配置字段，可以检查是否需要修改默认值。关闭提示会保留默认值和启停选择。','运行前需要补齐必填值。','保持默认值','查看配置'],
  'zh-TW':['新指令碼設定','這些新指令碼有設定欄位，可檢查是否需要修改預設值。關閉提示會保留預設值和啟停選擇。','執行前需要補齊必填值。','保留預設值','檢視設定'],
  es:['Configuración de scripts nuevos','Estos scripts nuevos tienen campos configurables. Revisa sus valores predeterminados. Cerrar conserva los valores y el estado de activación.','Completa los valores obligatorios antes de ejecutar.','Conservar valores','Abrir configuración'],
  ja:['新しいスクリプトの設定','新しいスクリプトには設定項目があります。既定値の変更が必要か確認できます。閉じると既定値と有効状態が維持されます。','実行前に必須項目を入力してください。','既定値を維持','設定を開く'],
  de:['Neue Skripte konfigurieren','Diese neuen Skripte haben konfigurierbare Felder. Prüfe die Standardwerte. Schließen behält Standardwerte und Aktivierungsstatus bei.','Pflichtwerte müssen vor der Ausführung ergänzt werden.','Standardwerte behalten','Einstellungen öffnen'],
  fr:['Paramètres des nouveaux scripts','Ces nouveaux scripts ont des champs configurables. Vérifiez leurs valeurs par défaut. Fermer conserve les valeurs et leur état d’activation.','Renseignez les champs requis avant l’exécution.','Conserver les valeurs','Ouvrir les paramètres'],
}
export const discoveryCatalogs: Record<string,Record<string,string>>=Object.fromEntries(Object.entries(messages).map(([locale,[title,description,missing,keep,configure]])=>[locale,{'discovery.title':title,'discovery.description':description,'discovery.missing':missing,'discovery.keep':keep,'discovery.configure':configure}]))
