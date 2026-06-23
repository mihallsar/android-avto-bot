export function formatPost(text: string): string {
  const apkUrlRegex = /https?:\/\/\S*\.apk\S*/gi;
  const apkUrls: string[] = [];

  let processed = text.replace(apkUrlRegex, (match) => {
    const placeholder = `__APK_URL_${apkUrls.length}__`;
    apkUrls.push(match);
    return placeholder;
  });

  processed = processed.replace(/https?:\/\/\S+/gi, "");

  processed = processed.replace(/\[([^\]]*)\]\(https?:\/\/[^)]+\)/g, (match) => {
    if (/\.apk/i.test(match)) return match;
    return "";
  });

  for (let i = 0; i < apkUrls.length; i++) {
    processed = processed.replace(`__APK_URL_${i}__`, apkUrls[i]!);
  }

  processed = processed
    .replace(/@[\w]{1,32}/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return processed;
}
