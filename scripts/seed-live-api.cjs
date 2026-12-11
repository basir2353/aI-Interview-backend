/**
 * Seed accounts + verify jobs on a live backend via HTTP API.
 * Usage: node scripts/seed-live-api.cjs [baseUrl]
 */
const BASE =
  (process.argv[2] || process.env.BACKEND_URL || 'https://ai-interview-backend-production-0429f361.up.railway.app').replace(
    /\/$/,
    ''
  );
const API = `${BASE}/api/v1`;

const ACCOUNTS = {
  admin: { email: 'admin@example.com', password: 'Admin123@' },
  recruiter: {
    email: 'recruiter@example.com',
    password: 'Recruiter123@',
    name: 'Demo Recruiter',
  },
  candidate: {
    email: 'candidate@example.com',
    password: 'Candidate123@',
    name: 'Test Candidate',
    phone: '+1-555-0100',
    location: 'Remote',
  },
};

async function req(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function main() {
  console.log('Seeding against:', BASE);

  const health = await fetch(`${BASE}/health`).then((r) => r.json()).catch((e) => ({ error: e.message }));
  console.log('Health:', health);

  const db = await fetch(`${BASE}/health/db`).then((r) => r.json()).catch((e) => ({ error: e.message }));
  console.log('DB health:', db);

  // 1) Admin login (env super-admin)
  let adminLogin = await req('POST', '/admin/login', ACCOUNTS.admin);
  if (!adminLogin.ok) {
    // try common fallbacks if Railway vars differ
    for (const password of ['admin123', 'Admin123', 'Admin@123']) {
      adminLogin = await req('POST', '/admin/login', { email: ACCOUNTS.admin.email, password });
      if (adminLogin.ok) {
        ACCOUNTS.admin.password = password;
        break;
      }
    }
  }
  if (!adminLogin.ok) {
    console.error('Admin login FAILED:', adminLogin.status, adminLogin.data);
    console.error('Set ADMIN_EMAIL / ADMIN_PASSWORD on Railway, then re-run.');
    process.exit(1);
  }
  const adminToken = adminLogin.data.token;
  console.log('Admin OK:', ACCOUNTS.admin.email);

  // 2) Recruiter — create or reset password
  const recruiters = await req('GET', '/admin/recruiters', null, adminToken);
  const existingRec =
    recruiters.ok &&
    Array.isArray(recruiters.data?.recruiters) &&
    recruiters.data.recruiters.find((r) => r.email === ACCOUNTS.recruiter.email);

  if (existingRec) {
    const patch = await req(
      'PATCH',
      `/admin/recruiters/${existingRec.id}`,
      { password: ACCOUNTS.recruiter.password, name: ACCOUNTS.recruiter.name, isActive: true },
      adminToken
    );
    console.log(patch.ok ? 'Recruiter password reset' : `Recruiter patch failed: ${JSON.stringify(patch.data)}`);
  } else {
    const created = await req(
      'POST',
      '/admin/recruiters',
      {
        email: ACCOUNTS.recruiter.email,
        password: ACCOUNTS.recruiter.password,
        name: ACCOUNTS.recruiter.name,
      },
      adminToken
    );
    if (created.ok || created.status === 409) {
      console.log(created.status === 409 ? 'Recruiter already exists' : 'Recruiter created');
    } else {
      console.error('Recruiter create FAILED:', created.status, created.data);
    }
  }

  const recLogin = await req('POST', '/recruiter/login', {
    email: ACCOUNTS.recruiter.email,
    password: ACCOUNTS.recruiter.password,
  });
  console.log(recLogin.ok ? 'Recruiter login OK' : `Recruiter login FAILED: ${JSON.stringify(recLogin.data)}`);

  // 3) Candidate — signup or set password via admin
  const signup = await req('POST', '/candidate/signup', ACCOUNTS.candidate);
  if (signup.ok) {
    console.log('Candidate signup OK:', ACCOUNTS.candidate.email);
  } else if (signup.status === 409) {
    const list = await req('GET', '/admin/candidates', null, adminToken);
    const cand =
      list.ok &&
      Array.isArray(list.data?.candidates) &&
      list.data.candidates.find((c) => (c.email || '').toLowerCase() === ACCOUNTS.candidate.email);
    if (cand) {
      const patch = await req(
        'PATCH',
        `/admin/candidates/${cand.id}`,
        { password: ACCOUNTS.candidate.password, name: ACCOUNTS.candidate.name },
        adminToken
      );
      console.log(patch.ok ? 'Candidate password reset' : `Candidate patch failed: ${JSON.stringify(patch.data)}`);
    } else {
      console.warn('Candidate email registered but not found in admin list — try login anyway');
    }
  } else {
    console.error('Candidate signup FAILED:', signup.status, signup.data);
  }

  const candLogin = await req('POST', '/candidate/login', {
    email: ACCOUNTS.candidate.email,
    password: ACCOUNTS.candidate.password,
  });
  console.log(candLogin.ok ? 'Candidate login OK' : `Candidate login FAILED: ${JSON.stringify(candLogin.data)}`);

  // 4) Jobs
  const jobs = await req('GET', '/public/jobs');
  const jobList = jobs.data?.jobs || [];
  console.log(`Jobs: ${jobList.length}`);
  for (const j of jobList) {
    console.log(` - ${j.title} (${j.role}) @ ${j.company_name || '—'}`);
  }

  console.log('\n========== CREDENTIALS ==========');
  console.log(`Admin:     ${ACCOUNTS.admin.email} / ${ACCOUNTS.admin.password}`);
  console.log(`Recruiter: ${ACCOUNTS.recruiter.email} / ${ACCOUNTS.recruiter.password}`);
  console.log(`Candidate: ${ACCOUNTS.candidate.email} / ${ACCOUNTS.candidate.password}`);
  console.log(`Backend:   ${BASE}`);
  console.log('=================================');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
