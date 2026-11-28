import { useDriverSession } from "@/features/driver/DriverSessionProvider";
import { ProfileScreen } from "@/features/profile/ProfileScreen";

/** Driver profile = shared profile + driver record + the real current assignment. */
export default function DriverProfile() {
  const { activeTrip, nextTrip, trips } = useDriverSession();
  const trip = activeTrip ?? nextTrip;
  return (
    <ProfileScreen
      role="DRIVER"
      completedTrips={trips.filter((t) => t.status === "COMPLETED").length}
      extraTitle="Current assignment"
      extraRows={
        trip
          ? [
              { icon: "bus-outline", label: "Bus", value: `${trip.busNumber} (${trip.registrationNumber})` },
              { icon: "map-outline", label: "Route", value: `${trip.routeCode} · ${trip.routeName}` },
            ]
          : [{ icon: "bus-outline", label: "Bus", value: "None assigned" }]
      }
    />
  );
}
