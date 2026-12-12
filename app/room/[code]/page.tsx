import { Suspense } from "react";
import RoomClient from "./RoomClient";

export default function RoomPage() {
  return (
    <Suspense fallback={<p className="m-auto text-muted">Loading room…</p>}>
      <RoomClient />
    </Suspense>
  );
}
