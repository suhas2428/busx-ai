import type { Metadata } from "next";
import Link from "next/link";
import { Status } from "@/components/booking/Status";
import { Heading, LinkButton } from "@/components/ui";
import { cityName } from "@/domain/cities";
import { formatTime, shortDate } from "@/domain/format";
import { currentUser } from "@/lib/auth";
import { listBookings, type BookingView } from "@/server/booking/view";

export const metadata: Metadata = { title: "My trips" };
export default async function Page() {
  const user = await currentUser();
  const all = user ? await listBookings(user.id) : [];
  // eslint-disable-next-line react-hooks/purity -- rendered on the server for each request
  const now = Date.now();
  const next = all.filter((b) => Date.parse(b.trip.departsAt) > now && !["CANCELLED", "REFUNDED", "REFUND_PENDING"].includes(b.status)).reverse(), past = all.filter((b) => !next.includes(b));
  return (
    <div className="max-w-3xl">
      <Heading>My trips</Heading>
      {!all.length && <div className="card p-6"><h2>No trips yet</h2><p className="mt-1 text-soft">Bookings you make appear here.{(!user || user.role === "GUEST") && " Sign in to see trips from another device."}</p><div className="mt-4 flex flex-wrap gap-3"><LinkButton href="/assistant">Book a bus</LinkButton>{(!user || user.role === "GUEST") && <LinkButton look="secondary" href="/login?next=/bookings">Sign in</LinkButton>}</div></div>}
      {next.length > 0 && <List title="Upcoming" items={next} />}
      {past.length > 0 && <List title="Past and cancelled" items={past} />}
    </div>
  );
}
function List({ title, items }: { title: string; items: BookingView[] }) {
  return (
    <section className="mb-8"><h2 className="mb-3">{title}</h2>
      <ul className="grid gap-3">{items.map((b) => (
        <li key={b.id} className="card relative flex flex-wrap items-center gap-x-6 gap-y-2 p-5 hover:bg-raised">
          <div className="mr-auto"><h3><Link href={`/bookings/${b.id}`} className="after:absolute after:inset-0 after:rounded-[1.25rem]">{cityName(b.sourceId)} to {cityName(b.destinationId)}</Link></h3><p className="text-soft">{shortDate(b.travelDate)}, {formatTime(b.boardingPoint?.time ?? b.trip.departsAt)}. {b.seats.length === 1 ? "Seat" : "Seats"} {b.seats.join(", ")}</p></div>
          <Status s={b.status} />
        </li>))}</ul>
    </section>
  );
}
