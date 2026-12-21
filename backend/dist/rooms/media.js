"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.useSfu = useSfu;
exports.iceServers = iceServers;
function useSfu(type) {
    return (type === 'broadcast' &&
        !!process.env.CLOUDFLARE_SFU_APP_ID?.trim() &&
        !!process.env.CLOUDFLARE_SFU_API_TOKEN?.trim());
}
async function iceServers() {
    const id = process.env.CLOUDFLARE_TURN_KEY_ID?.trim();
    const secret = process.env.CLOUDFLARE_TURN_API_TOKEN?.trim();
    const fallback = [{ urls: 'stun:stun.cloudflare.com:3478' }];
    if (!id && !secret)
        return fallback;
    if (id && secret) {
        try {
            const response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ ttl: 3600 }),
                signal: AbortSignal.timeout(4000),
                redirect: 'error',
            });
            if (!response.ok)
                throw new Error('TURN request failed');
            const { iceServers } = (await response.json());
            let hasRelay = false;
            const servers = iceServers.map(({ urls, username, credential }) => {
                const addresses = Array.isArray(urls) ? urls : [urls];
                if (!addresses.length ||
                    !addresses.every((url) => typeof url === 'string' && /^(stun|turn|turns):/i.test(url))) {
                    throw new Error('Invalid ICE URLs');
                }
                if (!addresses.some((url) => /^turns?:/i.test(url)))
                    return { urls };
                if (typeof username !== 'string' || !username || typeof credential !== 'string' || !credential) {
                    throw new Error('Missing TURN credentials');
                }
                hasRelay = true;
                return { urls, username, credential };
            });
            if (hasRelay)
                return servers;
        }
        catch {
        }
    }
    console.warn('Cloudflare TURN unavailable. Falling back to STUN only.');
    return fallback;
}
//# sourceMappingURL=media.js.map