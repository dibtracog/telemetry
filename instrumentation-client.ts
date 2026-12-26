// A persistent connection survives background-tab timer throttling. No UI or tracking.
if (process.env.NODE_ENV === 'production') {
  let session: EventSource | undefined;
  function connect() {
    session ??= new EventSource('/api/session');
  }
  window.addEventListener('pagehide', () => {
    session?.close();
    session = undefined;
  });
  window.addEventListener('pageshow', connect);
  connect();
}
