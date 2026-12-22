import { randomBytes } from 'node:crypto';
import { getDb } from '@/db';
import { ApiError } from '@/mock';
import { digest, emailAddress, hashPassword, rateLimit } from './crm-auth';
import { runWorkspaceRequest } from './crm-store';
import { sendMail } from './mail.mjs';

const lifetime = 30 * 60 * 1000;
const invalidLink = () => new ApiError(422, 'This reset link is invalid or expired. Request a new password reset email.');

function resetUrl(token) {
  const origin = process.env.CRM_PUBLIC_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:3000');
  const url = new URL('/recover-password', origin);
  if (!['http:', 'https:'].includes(url.protocol) || (process.env.VERCEL === '1' && url.protocol !== 'https:')) {
    throw new Error('CRM_PUBLIC_URL must use HTTPS on Vercel.');
  }
  url.hash = new URLSearchParams({ token }).toString();
  return url.href;
}

export async function requestPasswordReset(request, { workspaces, limits }, body) {
  await rateLimit(request, limits, 'forgot-password', 12, 3600);
  const email = emailAddress(body.email);
  // Apply the account limit to all addresses, including unregistered ones.
  await rateLimit(request, limits, 'forgot-account:' + digest(email), 3, 3600, true);
  const workspace = await workspaces.findOne({ 'state.users.email': email });
  const user = workspace?.state.users.find((member) => member.email === email && member.status === 'active');
  const credential = user && workspace.state.passwords[user.id];
  if (!credential) return { ok: true };

  const token = randomBytes(32).toString('hex');
  const resets = getDb().collection('crm_password_resets');
  const _id = digest(token);
  const link = resetUrl(token);
  await resets.insertOne({
    _id, companyId: workspace._id, userId: user.id, email,
    credential: digest(credential), expiresAt: new Date(Date.now() + lifetime),
  });

  try {
    await sendMail({
      to: user.email,
      subject: 'Reset your Founder OS password',
      text: 'We received a password reset request for your Founder OS account.\n\nReset your password: ' + link +
        '\n\nThis link expires in 30 minutes and can be used once. If you did not request a reset, you can ignore this email.',
      html: '<p>We received a password reset request for your Founder OS account.</p>' +
        '<p><a href="' + link.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '" style="display:inline-block;padding:12px 20px;background:#3a2f6b;color:white;border-radius:8px;text-decoration:none">Reset password</a></p>' +
        '<p>This link expires in 30 minutes and can be used once. If you did not request a reset, you can ignore this email.</p>',
    });
  } catch (error) {
    console.warn('Password reset email failed', { code: error.code || error.name });
    await resets.deleteOne({ _id });
  }
  return { ok: true };
}

export async function resetPassword(request, { workspaces, sessions, limits }, body) {
  await rateLimit(request, limits, 'reset-password', 15, 600);
  if (typeof body.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token)) throw invalidLink();
  const resets = getDb().collection('crm_password_resets');
  const reset = await resets.findOne({ _id: digest(body.token), expiresAt: { $gt: new Date() } });
  if (!reset) throw invalidLink();
  const workspace = await workspaces.findOne({ _id: reset.companyId });
  if (!workspace) throw invalidLink();
  const newCredential = await hashPassword(body.newPassword);

  await runWorkspaceRequest(workspaces, workspace, (state) => {
    const user = state.users.find((member) => member.id === reset.userId && member.email === reset.email && member.status === 'active');
    const previous = user && state.passwords[user.id];
    if (!previous || digest(previous) !== reset.credential || reset.expiresAt <= new Date()) throw invalidLink();
    // The workspace revision check makes competing reset requests mutually exclusive.
    state.passwords[user.id] = newCredential;
    delete user.mustChangePassword;
    delete user.temporaryPasswordIssuedAt;
    delete user.temporaryPasswordExpiresAt;
  });

  const scope = { companyId: reset.companyId, userId: reset.userId, credential: reset.credential };
  await Promise.allSettled([
    resets.deleteMany(scope),
    sessions.deleteMany(scope),
  ]);
}
