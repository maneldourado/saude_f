import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '../../../lib/server/auth';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    return NextResponse.json({
      authenticated: Boolean(user),
      user: user
        ? {
            id: user.id,
            username: user.username,
            displayName: user.displayName,
            employeeCode: user.employeeCode,
            role: user.role,
            permissions: user.permissions,
          }
        : null,
    });
  } catch (error) {
    console.error('Falha ao carregar sessão do usuário:', error);
    return NextResponse.json(
      { error: 'Não foi possível verificar a sessão.' },
      { status: 503 }
    );
  }
}
