// Round-robins across multiple API keys for a given env var prefix (e.g. GROQ_API_KEY,
// GROQ_API_KEY_2, GROQ_API_KEY_3, ...) so a demo can spread requests across several
// free-tier keys instead of hitting one key's rate limit.
export function createKeyRotator(envPrefix: string) {
  function loadKeys(): string[] {
    const keys: string[] = [];
    if (process.env[envPrefix]) keys.push(process.env[envPrefix]!);
    for (let i = 2; i <= 10; i++) {
      const key = process.env[`${envPrefix}_${i}`];
      if (key) keys.push(key);
    }
    return keys;
  }

  const keys = loadKeys();
  let cursor = 0;

  return function nextKey(): string {
    if (keys.length === 0) {
      throw new Error(
        `No API key configured for ${envPrefix}. Set ${envPrefix} (and optionally ${envPrefix}_2, ${envPrefix}_3, ...) in .env.local.`,
      );
    }
    const key = keys[cursor % keys.length];
    cursor++;
    return key;
  };
}
