// Development-only: do not mount authentication-dependent components until this
// workspace has its real public configuration. Never substitute dummy keys.
export default function DevelopmentSetup() {
  return <main style={{ maxWidth: 560, margin: '12vh auto', padding: '32px', fontFamily: 'Georgia, serif', color: '#111', border: '1px solid #e8d4d8', borderRadius: 12, lineHeight: 1.6 }}>
    <h1 style={{ marginTop: 0 }}>The Parlor</h1>
    <h2 style={{ fontSize: 22 }}>Finish setting up this preview</h2>
    <p>This development workspace is missing its Supabase connection settings.</p>
    <p>Add these values to the workspace environment or a <code>.env.local</code> file in the project folder:</p>
    <ul><li><code>NEXT_PUBLIC_SUPABASE_URL</code></li><li><code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code></li></ul>
    <p>Use the project URL and public anon key from Supabase → Project Settings → API, then restart the development server.</p>
    <p style={{ color: '#777', fontSize: 13 }}>Server features also need their configured server credentials. This setup screen only appears in development.</p>
  </main>
}
