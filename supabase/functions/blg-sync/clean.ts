const decode = (s: string) => s.replace(/&#(?:x([\da-f]+)|(\d+));?/gi, (_, h, d) => String.fromCharCode(parseInt(h || d, h ? 16 : 10))).replace(/&colon;/gi, ':').replace(/&(?:tab|newline);/gi, '').replace(/[\u0000-\u0020]/g, '');

/** Normalize only executable markup; preserve article formatting and allowed embeds. */
export function cleanHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<(object|embed)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:object|embed|base)\b[^>]*>/gi, '')
    .replace(/<iframe\b([^>]*)>([\s\S]*?)<\/iframe\s*>/gi, (_, attrs: string, body: string) => {
      const match = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      try {
        const host = new URL(match?.[1] ?? match?.[2] ?? match?.[3] ?? '', 'https://goplanvia.com').hostname.toLowerCase();
        if (!['youtube.com', 'youtube-nocookie.com', 'vimeo.com'].some(h => host === h || host.endsWith(`.${h}`))) return '';
      } catch { return ''; }
      return `<iframe${attrs.replace(/\s+sandbox\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')} sandbox="allow-scripts allow-same-origin allow-presentation">${body}</iframe>`;
    })
    .replace(/<[^>]+>/g, tag => tag
      .replace(/\s+(?:on[^\s=/>]+|srcdoc)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+(href|src|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (attribute, _name, a, b, c) => /^(?:javascript|data):/i.test(decode(a ?? b ?? c ?? '')) ? '' : attribute));
}