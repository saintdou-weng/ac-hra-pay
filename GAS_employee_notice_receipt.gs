/* Existing AC_HRA_PAY_BOT notify handler calls this only after Telegram delivery. */
function payEmployeeNoticeSaveReceipt_(payload, reportModule, period, telegram) {
  if (reportModule !== 'employee' || payload.reportScope !== 'factory' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(period)) return;
  const messageId = String(telegram?.result?.message_id || '');
  if (!messageId) return;
  PropertiesService.getScriptProperties().setProperty('employee_notice_receipt_' + period,
    JSON.stringify({sentAt:new Date().toISOString(),messageId}));
}
function payEmployeeNoticeReceipt_(period) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(period || ''))) throw Error('Invalid reporting month');
  const raw = PropertiesService.getScriptProperties().getProperty('employee_notice_receipt_' + period);
  if (raw) return {...JSON.parse(raw),period,sent:true};
  // Historic manual sends recorded the Telegram outcome but did not retain the scope.
  const history = payActivity('employee',period);
  const manual = history.summary && history.meta?.source === 'telegram-receipt' &&
    !history.meta?.reportScope && payRawHasMonth('employee',period);
  return manual ? {period,sent:true,sentAt:history.summary} : {period,sent:false};
}

function verifyPayEmployeeNoticeReceipt() {
  const d = new Date();
  const period = Utilities.formatDate(new Date(d.getFullYear(),d.getMonth()-1,10), CFG().TZ, 'yyyy-MM');
  const r = payEmployeeNoticeReceipt_(period);
  const verified = {period,manualDelivery:r.sent};
  console.log(JSON.stringify(verified));
  return verified;
}
