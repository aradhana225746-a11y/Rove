export function validSource(url, trustedHosts) {
  try {
    const u=new URL(url);
    if(u.protocol!=="https:" || u.username || u.password || u.port) return false;
    // Exact allowlist only. Subdomains must be approved separately.
    return trustedHosts.includes(u.hostname.toLowerCase().replace(/\.$/,""));
  } catch { return false; }
}

