export function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    import('node:dns').then((dns) => {
      dns.setDefaultResultOrder('ipv4first');
    });
  }
}
