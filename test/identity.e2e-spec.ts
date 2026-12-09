import { JwtService } from '@nestjs/jwt';
import { MailError } from '@nestjs/mail';
import { hash } from 'bcryptjs';
import request from 'supertest';
import { User } from '../src/modules/identity/users/user.entity.js';
import { newObjectId } from '../src/shared/database/object-id.js';
import { createTestApp, type TestApp } from './utils/test-app.js';
import { createUser, TEST_PASSWORD, uniqueEmail } from './utils/users.js';

const NOT_LOGGED_IN = '🚫 You are not logged in. Please login and try again.';
const NOT_AUTHORIZED = '🚫 You are not authorized to access this route';
const DEACTIVATED =
  '🛑 Your account has been deactivated. Please contact support.';

describe('Identity (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());
  const users = () => testApp.dataSource.getRepository(User);
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const logIn = (email: string, password: string) =>
    http().post('/api/v1/auth/logIn').send({ email, password });

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  beforeEach(() => {
    testApp.mailbox.clear();
  });

  afterAll(async () => {
    await testApp.close();
  });

  describe('sign-up', () => {
    it('creates an employee whatever role the body claims, and sends the welcome mail', async () => {
      const email = uniqueEmail();
      const response = await http().post('/api/v1/auth/signUp').send({
        name: 'New Person',
        email: email.toUpperCase(),
        password: 'abc123',
        passwordConfirmation: 'abc123',
        phone: '01012345678',
        role: 'admin',
      });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        message: 'User registered successfully',
        data: {
          name: 'New Person',
          email,
          role: 'employee',
          active: true,
          organizations: [],
        },
      });
      expect(response.body.data.jobId).toBeGreaterThanOrEqual(100);
      expect(response.body.data).not.toHaveProperty('passwordHash');
      expect(typeof response.body.accessToken).toBe('string');
      expect(typeof response.body.refreshToken).toBe('string');
      await vi.waitFor(() =>
        testApp.mailbox.assertSent({
          to: email,
          subject: 'Welcome to Akhdar Company!',
        }),
      );
    });

    it('refuses a registered email and reports field errors in the legacy shape', async () => {
      const { user } = await createUser(testApp);
      const duplicate = await http().post('/api/v1/auth/signUp').send({
        name: 'Someone',
        email: user.email,
        password: 'abc123',
        passwordConfirmation: 'abc123',
      });
      expect(duplicate.status).toBe(400);
      expect(duplicate.body).toEqual({
        status: 'fail',
        message: '🛑 Email already in use',
      });

      const invalid = await http().post('/api/v1/auth/signUp').send({
        email: 'x@example.com',
        password: 'abcdef',
        passwordConfirmation: 'other',
      });
      expect(invalid.status).toBe(400);
      expect(invalid.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'field',
            path: 'name',
            msg: 'name is required',
            location: 'body',
          }),
          expect.objectContaining({
            path: 'password',
            msg: 'Password must contain at least one letter and one number',
          }),
          expect.objectContaining({
            path: 'passwordConfirmation',
            msg: 'Password confirmation does not match password',
          }),
        ]),
      );
    });

    it('rejects links to organizations that do not exist', async () => {
      const response = await http()
        .post('/api/v1/auth/signUp')
        .send({
          name: 'Linked Person',
          email: uniqueEmail(),
          password: 'abc123',
          passwordConfirmation: 'abc123',
          organizations: [{ organization_id: newObjectId() }],
        });
      expect(response.status).toBe(400);
      expect(response.body.errors[0]).toMatchObject({
        path: 'organizations',
        msg: 'Organization not found',
      });
    });
  });

  describe('sign-in and tokens', () => {
    it('answers a wrong password and an unknown email the same way', async () => {
      const { user } = await createUser(testApp);
      for (const [email, password] of [
        [user.email, 'wrong1'],
        [uniqueEmail(), TEST_PASSWORD],
      ] as const) {
        const response = await logIn(email, password);
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
          status: 'fail',
          message: '🛑 Invalid email or password',
        });
      }
    });

    it('signs in, and reveals a deactivated account only after a correct password', async () => {
      const { user } = await createUser(testApp);
      const ok = await logIn(user.email.toUpperCase(), TEST_PASSWORD);
      expect(ok.status).toBe(200);
      expect(ok.body).toMatchObject({
        message: 'Logged in successfully',
        data: { id: user.id },
      });

      await users().update({ id: user.id }, { active: false });
      expect((await logIn(user.email, 'wrong1')).status).toBe(401);
      const blocked = await logIn(user.email, TEST_PASSWORD);
      expect(blocked.status).toBe(403);
      expect(blocked.body.message).toBe(DEACTIVATED);
      const withToken = await http()
        .get('/api/v1/userDashboard/getMyData')
        .set(bearer(ok.body.accessToken));
      expect(withToken.status).toBe(403);
      expect(withToken.body.message).toBe(DEACTIVATED);
    });

    it('accepts a legacy bcrypt hash once and replaces it', async () => {
      const { user } = await createUser(testApp, {
        passwordHash: await hash('legacy123', 8),
      });
      expect((await logIn(user.email, 'legacy123')).status).toBe(200);
      const stored = await users().findOneByOrFail({ id: user.id });
      expect(stored.passwordHash).not.toMatch(/^\$2/);
      expect((await logIn(user.email, 'legacy123')).status).toBe(200);
    });

    it('answers protected routes with the legacy token errors', async () => {
      const { user } = await createUser(testApp);
      const jwt = testApp.app.get(JwtService);
      const me = (token?: string) => {
        const pending = http().get('/api/v1/userDashboard/getMyData');
        return token ? pending.set(bearer(token)) : pending;
      };

      expect((await me()).body).toEqual({
        status: 'fail',
        message: NOT_LOGGED_IN,
      });
      expect((await me('not-a-jwt')).body.message).toBe('🛑 Invalid token');
      const expired = await jwt.signAsync(
        { userId: user.id },
        { expiresIn: -10 },
      );
      expect((await me(expired)).body.message).toBe(
        '⏰ Token expired. Please login again.',
      );
      const orphan = await jwt.signAsync({ userId: newObjectId() });
      expect((await me(orphan)).body.message).toBe('🛑 User not found');

      const { refreshToken, accessToken } = (
        await logIn(user.email, TEST_PASSWORD)
      ).body;
      const asBearer = await me(refreshToken);
      expect(asBearer.status).toBe(401);
      expect(asBearer.body.message).toBe('🛑 Invalid token');
      expect((await me(accessToken)).status).toBe(200);
    });

    it('refreshes with the refresh token only, until logout', async () => {
      const { user } = await createUser(testApp);
      const { accessToken, refreshToken } = (
        await logIn(user.email, TEST_PASSWORD)
      ).body;
      const refresh = (token?: string) =>
        http().post('/api/v1/auth/refresh').send({ refreshToken: token });

      const ok = await refresh(refreshToken);
      expect(ok.status).toBe(200);
      expect(ok.body).toEqual({
        status: 'success',
        data: { accessToken: expect.any(String) },
      });
      expect((await refresh()).body).toEqual({
        status: 'fail',
        message: 'Refresh token required',
      });
      expect((await refresh(accessToken)).body.message).toBe(
        'Invalid refresh token',
      );

      const logout = await http()
        .post('/api/v1/auth/logout')
        .set(bearer(accessToken));
      expect(logout.status).toBe(200);
      expect(logout.body).toEqual({
        status: 'success',
        data: { message: 'Logged out successfully' },
      });
      expect((await refresh(refreshToken)).status).toBe(401);
    });
  });

  describe('admin dashboard', () => {
    let adminToken: string;

    beforeAll(async () => {
      adminToken = (await createUser(testApp, { role: 'admin' })).token;
    });

    it('is closed to other roles', async () => {
      const { token } = await createUser(testApp, { role: 'CEO' });
      const response = await http()
        .get('/api/v1/adminDashboard')
        .set(bearer(token));
      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        status: 'fail',
        message: NOT_AUTHORIZED,
      });
    });

    it('creates, lists, reads, re-roles, deactivates and reactivates users', async () => {
      const email = uniqueEmail();
      const created = await http()
        .post('/api/v1/adminDashboard')
        .set(bearer(adminToken))
        .send({
          name: 'Made By Admin',
          email,
          password: 'abc123',
          passwordConfirmation: 'abc123',
          role: 'CEO',
        });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({
        message: 'User created successfully',
        data: { email, role: 'CEO' },
      });
      const id: string = created.body.data.id;

      const duplicate = await http()
        .post('/api/v1/adminDashboard')
        .set(bearer(adminToken))
        .send({
          name: 'Made By Admin',
          email,
          password: 'abc123',
          passwordConfirmation: 'abc123',
        });
      expect(duplicate.body).toEqual({
        status: 'fail',
        message: '🛑 Email already exists',
      });

      const list = await http()
        .get('/api/v1/adminDashboard')
        .query({ keyword: 'Made By Admin', fields: 'name' })
        .set(bearer(adminToken));
      expect(list.status).toBe(200);
      expect(list.body).toMatchObject({
        message: 'Users fetched successfully',
        results: 1,
        data: [{ id, name: 'Made By Admin' }],
        paginationResult: { currentPage: 1 },
      });
      expect(Object.keys(list.body.data[0]).sort()).toEqual(['id', 'name']);

      const secretSearch = await http()
        .get('/api/v1/adminDashboard')
        .query({ keyword: '$scrypt' })
        .set(bearer(adminToken));
      expect(secretSearch.body.results).toBe(0);

      expect(
        (
          await http()
            .get(`/api/v1/adminDashboard/${id}`)
            .set(bearer(adminToken))
        ).body,
      ).toMatchObject({
        message: 'User retrieved successfully',
        data: { id },
      });

      const noRole = await http()
        .patch(`/api/v1/adminDashboard/${id}`)
        .set(bearer(adminToken))
        .send({});
      expect(noRole.body).toEqual({
        status: 'fail',
        message: '🛑 Role is required to update the user',
      });
      const reRoled = await http()
        .patch(`/api/v1/adminDashboard/${id}`)
        .set(bearer(adminToken))
        .send({ role: 'supplier' });
      expect(reRoled.body).toMatchObject({
        message: 'User role updated successfully',
        data: { role: 'supplier' },
      });

      const off = await http()
        .patch(`/api/v1/adminDashboard/deactivate/${id}`)
        .set(bearer(adminToken));
      expect(off.status).toBe(202);
      expect(off.body).toEqual({ message: 'User deactivated successfully' });
      expect((await logIn(email, 'abc123')).status).toBe(403);
      expect(
        (
          await http()
            .patch(`/api/v1/adminDashboard/activate/${id}`)
            .set(bearer(adminToken))
        ).status,
      ).toBe(202);
      expect((await logIn(email, 'abc123')).status).toBe(200);
    });

    it('validates ids and reports missing users', async () => {
      const invalid = await http()
        .get('/api/v1/adminDashboard/123')
        .set(bearer(adminToken));
      expect(invalid.status).toBe(400);
      expect(invalid.body.errors).toEqual([
        {
          type: 'field',
          value: '123',
          msg: 'Invalid User Id Format',
          path: 'id',
          location: 'params',
        },
      ]);
      const id = newObjectId();
      const missing = await http()
        .get(`/api/v1/adminDashboard/${id}`)
        .set(bearer(adminToken));
      expect(missing.status).toBe(404);
      expect(missing.body.message).toBe(`🛑 No document for this ID: ${id}`);
      expect(
        (
          await http()
            .patch(`/api/v1/adminDashboard/deactivate/${id}`)
            .set(bearer(adminToken))
        ).status,
      ).toBe(404);
    });
  });

  describe('own account', () => {
    it('reads and updates the signed-in user', async () => {
      const { user, token } = await createUser(testApp);
      const { user: other } = await createUser(testApp);

      const me = await http()
        .get('/api/v1/userDashboard/getMyData')
        .set(bearer(token));
      expect(me.body).toMatchObject({
        status: 'success',
        message: 'User data retrieved successfully',
        data: { id: user.id, email: user.email },
      });

      const taken = await http()
        .patch('/api/v1/userDashboard/updateMyData')
        .set(bearer(token))
        .send({ email: other.email });
      expect(taken.body).toEqual({
        status: 'fail',
        message: '🛑 This email is already in use.',
      });

      const updated = await http()
        .patch('/api/v1/userDashboard/updateMyData')
        .set(bearer(token))
        .send({ name: 'Renamed', role: 'admin' });
      expect(updated.body).toMatchObject({
        data: { name: 'Renamed', role: 'employee', email: user.email },
      });
    });

    it('changes the password and revokes earlier tokens', async () => {
      const { user } = await createUser(testApp);
      const earlier = await testApp.app.get(JwtService).signAsync({
        userId: user.id,
        iat: Math.floor(Date.now() / 1000) - 60,
      });

      const wrong = await http()
        .patch('/api/v1/updatePassword')
        .set(bearer(earlier))
        .send({
          currentPassword: 'nope12',
          newPassword: 'newpass1',
          newPasswordConfirm: 'newpass1',
        });
      expect(wrong.body).toEqual({
        status: 'fail',
        message:
          '🛑 Current or new password is invalid. Please check and try again.',
      });

      const changed = await http()
        .patch('/api/v1/updatePassword')
        .set(bearer(earlier))
        .send({
          currentPassword: TEST_PASSWORD,
          newPassword: 'newpass1',
          newPasswordConfirm: 'newpass1',
        });
      expect(changed.status).toBe(200);
      expect(changed.body).toMatchObject({
        status: 'success',
        message: 'Password updated successfully',
      });

      const revoked = await http()
        .get('/api/v1/userDashboard/getMyData')
        .set(bearer(earlier));
      expect(revoked.body.message).toBe(
        '🛑 Password changed recently. Please login again.',
      );
      expect(
        (
          await http()
            .get('/api/v1/userDashboard/getMyData')
            .set(bearer(changed.body.accessToken))
        ).status,
      ).toBe(200);
      expect((await logIn(user.email, TEST_PASSWORD)).status).toBe(401);
      expect((await logIn(user.email, 'newpass1')).status).toBe(200);
    });
  });

  describe('password reset', () => {
    const lastCode = () => {
      const code = /\b(\d{6})\b/.exec(
        testApp.mailbox.mails.at(-1)?.text ?? '',
      )?.[1];
      if (!code) throw new Error('no reset code was mailed');
      return code;
    };

    it('runs the whole flow and requires an unexpired, verified code', async () => {
      const { user } = await createUser(testApp);
      const send = await http()
        .post('/api/v1/forgetPassword/sendResetCode')
        .send({ email: user.email });
      expect(send.status).toBe(200);
      expect(send.body).toEqual({ message: 'Reset code sent to your email' });
      testApp.mailbox.assertSent({
        to: user.email,
        subject: 'Reset your password',
      });

      const early = await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: user.email,
          newPassword: 'reset123',
          confirmNewPassword: 'reset123',
        });
      expect(early.body).toEqual({
        status: 'fail',
        message: '🛑 Reset code is not verified',
      });

      const resend = await http()
        .post('/api/v1/forgetPassword/resendResetCode')
        .send({ email: user.email });
      expect(resend.status).toBe(429);
      expect(resend.body.message).toMatch(
        /^⏳ Please wait \d+ seconds before requesting a new code$/,
      );

      const verify = await http()
        .post('/api/v1/forgetPassword/verifyResetCode')
        .send({ resetCode: lastCode() });
      expect(verify.body).toEqual({
        message: 'Reset code verified successfully',
      });

      const reset = await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: user.email,
          newPassword: 'reset123',
          confirmNewPassword: 'reset123',
        });
      expect(reset.status).toBe(200);
      expect(reset.body).toEqual({
        message: 'Password has been reset successfully',
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
      });
      expect((await logIn(user.email, 'reset123')).status).toBe(200);

      const again = await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: user.email,
          newPassword: 'reset456',
          confirmNewPassword: 'reset456',
        });
      expect(again.status).toBe(400);

      await users().update(
        { id: user.id },
        {
          passwordResetCodeVerified: true,
          passwordResetCodeExpiresAt: new Date(Date.now() - 1000),
        },
      );
      const expired = await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: user.email,
          newPassword: 'reset456',
          confirmNewPassword: 'reset456',
        });
      expect(expired.body.message).toBe('🛑 Reset code is not verified');
    });

    it('discards a code after five wrong guesses for the account', async () => {
      const { user } = await createUser(testApp);
      await http()
        .post('/api/v1/forgetPassword/sendResetCode')
        .send({ email: user.email });
      const code = lastCode();
      const wrong = code === '123456' ? '654321' : '123456';
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const response = await http()
          .post('/api/v1/forgetPassword/verifyResetCode')
          .send({ resetCode: wrong, email: user.email });
        expect(response.status).toBe(401);
        expect(response.body.message).toBe('🛑 Invalid or expired reset code');
      }
      const right = await http()
        .post('/api/v1/forgetPassword/verifyResetCode')
        .send({ resetCode: code, email: user.email });
      expect(right.status).toBe(401);
    });

    it('reports unknown emails and mail failures as legacy did', async () => {
      const email = uniqueEmail();
      const unknown = await http()
        .post('/api/v1/forgetPassword/sendResetCode')
        .send({ email });
      expect(unknown.status).toBe(404);
      expect(unknown.body.message).toBe(
        `🛑 No user found with this email: ${email}`,
      );

      const { user } = await createUser(testApp);
      testApp.mailbox.failNext(
        new MailError('mailbox unavailable', { permanent: true }),
      );
      const failed = await http()
        .post('/api/v1/forgetPassword/sendResetCode')
        .send({ email: user.email });
      expect(failed.status).toBe(500);
      expect(failed.body).toEqual({
        status: 'error',
        message: '🛑 Failed to send reset email',
      });
      const stored = await users().findOneByOrFail({ id: user.id });
      expect(stored.passwordResetCode).toBeNull();
    });
  });
});
