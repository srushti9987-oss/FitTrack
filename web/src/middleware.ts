import { NextResponse, type NextRequest } from "next/server";

// Cheap first gate: no session cookie means no app pages. The API still verifies the session on every request.
export function middleware(req: NextRequest) {
  if (!req.cookies.get("ft_token")) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}
export const config = {
  matcher: ["/dashboard/:path*", "/today/:path*", "/plan/:path*", "/workouts/:path*", "/exercises/:path*", "/progress/:path*", "/goals/:path*", "/profile/:path*", "/admin/:path*",
    "/nutrition/:path*", "/ask/:path*", "/messages/:path*", "/sessions/:path*", "/settings/:path*", "/trainer/:path*", "/onboarding/:path*", "/notifications/:path*"],
};
