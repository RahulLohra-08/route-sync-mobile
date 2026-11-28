// src/features/admin/admin.api.ts
// Endpoints verified in the backend (role ADMIN):
//   GET   /api/v1/admin/trips            -> TripResponse[]   (all trips)
//   GET   /api/v1/admin/trips/{id}       -> TripResponse     (incl. current lat/lng + lastLocationUpdate)
//   PATCH /api/v1/admin/trips/{id}/complete | /cancel
//   GET   /api/v1/admin/routes           -> RouteResponse[]
//   GET   /api/v1/drivers                -> DriverResponse[]
//   GET   /api/v1/buses                  -> BusResponse[]    (shared with passengers/drivers)
import type { RouteResponse, TripResponse } from "@/features/passenger/passenger.types";
import type { DriverProfile } from "@/features/profile/profile.api";
import { apiClient } from "@/services/api/api-client";

export const adminApi = {
  getTrips: async () => (await apiClient.get<TripResponse[]>("/api/v1/admin/trips")).data,
  getTrip: async (tripId: string) =>
    (await apiClient.get<TripResponse>(`/api/v1/admin/trips/${tripId}`)).data,
  completeTrip: async (tripId: string) =>
    (await apiClient.patch<TripResponse>(`/api/v1/admin/trips/${tripId}/complete`)).data,
  cancelTrip: async (tripId: string) =>
    (await apiClient.patch<TripResponse>(`/api/v1/admin/trips/${tripId}/cancel`)).data,
  getRoutes: async () => (await apiClient.get<RouteResponse[]>("/api/v1/admin/routes")).data,
  getDrivers: async () => (await apiClient.get<DriverProfile[]>("/api/v1/drivers")).data,
};
