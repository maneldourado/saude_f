import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
} from '../../../lib/server/auth';

export const runtime = 'nodejs';

export async function POST() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === 'production' ||
      process.env.APP_COOKIE_SECURE === 'true',
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
  return response;
}
