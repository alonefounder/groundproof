import { NextResponse } from "next/server";
import { check } from "@/lib/checker";

export async function POST(req: Request) {
  const { claim } = await req.json();
  return NextResponse.json(check(String(claim ?? "").slice(0, 600)));
}
