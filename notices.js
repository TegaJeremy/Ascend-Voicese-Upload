// Makes every message easy to see: red for problems, green otherwise
document.head.append(Object.assign(document.createElement('style'), { textContent: `
.notice:not(:empty){display:block;padding:.8rem 1rem;border-radius:8px;border:2px solid #1b7f4b;background:#e6f6ec;color:#0f4d2d;font-weight:600}
.notice.bad:not(:empty){border-color:#c62828;background:#fdecea;color:#8e1111}
#msg.notice{z-index:20}` }));
['msg', 'note', 'err'].forEach(id => {
  const e = document.getElementById(id);
  if (!e) return;
  e.classList.add('notice');
  new MutationObserver(() => {
    e.classList.toggle('bad', /fail|wrong|could not|closed|locked|error|only|need|add |already|not |again|choose|incorrect/i.test(e.textContent));
    if (e.textContent) e.scrollIntoView({ block: 'nearest' });
  }).observe(e, { childList: true });
});

// Say what really went wrong instead of "Failed to fetch"
const realFetch = window.fetch.bind(window);
window.fetch = async (url, options) => {
  if (url !== window.API && url !== window.AUTH) return realFetch(url, options);
  const admin = !!document.getElementById('nav');
  const login = url === window.AUTH;
  const link = String(url || '');
  // singers get plain words; admins also get a hint about what to check
  const fail = (plain, hint) => { throw new Error(admin && hint ? `${plain} (${hint})` : plain); };
  const setup = 'This page is not set up properly yet. Please tell the choir admin.';
  if (!login && !/\/macros\/s\/[^/]+\/exec$/.test(link)) fail(setup, 'config.js: the Google link must end in /exec');
  if (login && !/^https:\/\/[^/]+\.supabase\.co\/functions\/v1\/.+/.test(link)) fail(setup, 'config.js: check the Supabase link');
  let res;
  try { res = await realFetch(url, options); }
  catch (e) {
    fail('No internet connection. Turn on your data or Wi-Fi, then try again.',
      navigator.onLine && `If your internet is fine, check the ${login ? 'Supabase' : 'Google'} link and deployment`);
  }
  try { await res.clone().json(); }
  catch (e) { fail('Something went wrong on our side. Please try again in a few minutes.', `${login ? 'Supabase' : 'Google'} returned code ${res.status}`); }
  return res;
};
