const TRIGGERS: Record<string, string> = {
  onLoad: '画面を開いたとき',
  onClick: '押したとき',
  onChange: '値を変えたとき',
  onSubmit: '送信したとき',
};

/** When an event happens, in words. Anything unknown is shown as written. */
export const describeTrigger = (trigger: string): string => TRIGGERS[trigger] ?? trigger;
