"use client";

import { useEffect } from "react";
import { initPwa } from "@/lib/services/pwa";

export function PwaInit() {
  useEffect(() => initPwa(), []);
  return null;
}
