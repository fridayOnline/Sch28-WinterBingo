// Discord messages. No Cloudflare runtime imports, so tests run these on Node.
import type { state } from './bingo';
type Group = Awaited<ReturnType<typeof state>>['groups'][number];

// Same JST dates as public/season.js and the production crons in wrangler.jsonc.
const seasons: Record<string, string> = {
  '2026-12-26': '⛄️ ビンゴが年末の絵柄に変わりました！',
  '2027-01-01': '🎍 あけましておめでとう！ ビンゴがお正月の絵柄に変わりました！'
};
const plain = (value: string) => value.replace(/\s+/g, ' ').replace(/[\\*_~`|[<]/g, '\\$&');

export function seasonText(at: number, site: string) {
  const text = seasons[new Date(at + 9 * 3600000).toISOString().slice(0, 10)];
  return text ? `${text}\n${site}/` : null;
}

export function completionText(group: Group, cardNumber: number, position: number, site: string) {
  const second = cardNumber === 2 ? group.secondCard! : null;
  const mission = (second ?? group).missions[position]!;
  const count = group.completed.length + (second?.completed.length ?? 0);
  return `🎉 ${plain(group.name)}の${plain(mission.completedBy!)}さんが「${plain(mission.title)}」を達成！\n`
    + `班の達成率 ${(count - 1) * 4}% → ${count * 4}%\n`
    + `${site}/card-preview.html?group=${encodeURIComponent(group.id)}`;
}

// Never throws and never logs the webhook URL: it is a secret, and a failed post must not affect the card.
export async function send(webhook: string | undefined, content: string) {
  if (!webhook) return;
  const post = () => fetch(webhook, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    // flags 4 = SUPPRESS_EMBEDS
    body: JSON.stringify({content, allowed_mentions: {parse: []}, flags: 4}),
    signal: AbortSignal.timeout(5000)
  });
  try {
    let response = await post();
    if (response.status === 429) {
      // shortcut: one retry, so a long burst can drop posts; use a queue if that happens.
      const {retry_after} = await response.json() as {retry_after: number};
      await new Promise(resolve => setTimeout(resolve, retry_after * 1000));
      response = await post();
    }
    if (!response.ok) console.error('Discord notification failed', response.status);
  } catch {
    console.error('Discord notification failed');
  }
}
