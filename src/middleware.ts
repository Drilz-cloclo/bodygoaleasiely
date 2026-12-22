import { NextResponse, type NextRequest } from "next/server";

// Ancienne adresse (orthographe « Easiely ») : redirection permanente vers la nouvelle,
// en conservant le chemin et les paramètres.
const OLD_HOST = "bodygoaleasiely.vercel.app";
const NEW_HOST = "bodygoaleasily.vercel.app";

export function middleware(req: NextRequest) {
  if (req.headers.get("host") !== OLD_HOST) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.protocol = "https:";
  url.host = NEW_HOST;
  url.port = "";
  return NextResponse.redirect(url, 308);
}

export const config = {
  matcher: "/:path*",
};
