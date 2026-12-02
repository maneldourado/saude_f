import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  if (process.env.NODE_ENV !== 'production') {
    return NextResponse.next();
  }

  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    .trim()
    .toLowerCase();
  const isHttps =
    forwardedProto === 'https' ||
    (!forwardedProto && request.nextUrl.protocol === 'https:');

  if (isHttps) {
    return NextResponse.next();
  }

  const httpsUrl = request.nextUrl.clone();
  httpsUrl.protocol = 'https:';
  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    .trim();
  const host = forwardedHost || request.headers.get('host');
  if (host) {
    const hostUrl = new URL(`http://${host}`);
    httpsUrl.hostname = hostUrl.hostname;
    httpsUrl.port = hostUrl.port;
  }

  return NextResponse.redirect(httpsUrl, 308);
}
