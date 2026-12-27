import { authOptions, accountRedirect } from './mobilePlatform';
test('iOS uses a memory-only auth session without accepting URL tokens', () => {
  expect(authOptions(true)).toEqual({ auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } });
  expect(authOptions(false)).toEqual({});
});
test('native confirmation returns to the configured HTTPS web account', () => {
  const previous = process.env.REACT_APP_WEB_BASE_URL;
  try {
    process.env.REACT_APP_WEB_BASE_URL = 'https://staging.example.invalid';
    expect(accountRedirect('/reset-password', true)).toBe('https://staging.example.invalid/reset-password');
    process.env.REACT_APP_WEB_BASE_URL = 'http://staging.example.invalid';
    expect(() => accountRedirect('/reset-password', true)).toThrow();
  } finally { if (previous === undefined) delete process.env.REACT_APP_WEB_BASE_URL; else process.env.REACT_APP_WEB_BASE_URL = previous; }
});
