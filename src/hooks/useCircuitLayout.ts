import { useQuery } from '@tanstack/react-query';
import type { Race } from '../api/jolpica';
import { findMeeting } from '../api/openf1';
import { getLayout, getSectorLinesFor } from '../lib/sectorLines';
import { useSchedule } from './useSeason';

/** Track layout, sector lines and OpenF1 meeting (circuit type) for a race, shared by race pages and the Dashboard. */
export function useCircuitLayout(race: Race) {
  const circuitId = race.Circuit.circuitId;
  // OpenF1 starts in 2023: for older seasons, this year's race at the same circuit gives the circuit key.
  const current = useSchedule('current');
  const sameNow = (current.data ?? []).find((r) => r.Circuit.circuitId === circuitId);
  const meeting = useQuery({
    queryKey: ['meeting-for', race.season, race.round, sameNow?.date],
    enabled: !current.isLoading,
    staleTime: Infinity,
    queryFn: ({ signal }) => findMeeting([race.date, ...(sameNow ? [sameNow.date] : [])], signal),
  });
  const layout = useQuery({
    queryKey: ['circuit', meeting.data?.circuit_key, meeting.data?.year],
    enabled: !!meeting.data,
    staleTime: Infinity,
    queryFn: ({ signal }) => getLayout(meeting.data!.circuit_key, meeting.data!.year, meeting.data!.meeting_key, signal),
  });
  const lines = useQuery<Awaited<ReturnType<typeof getSectorLinesFor>>>({
    queryKey: ['sector-lines', meeting.data?.meeting_key],
    enabled: !!meeting.data,
    // Lines borrowed from an earlier year are checked again later, so the weekend's own laps replace them once it starts.
    staleTime: (q) => (q.state.data && q.state.data.year !== meeting.data?.year ? 30 * 60_000 : Infinity),
    queryFn: ({ signal }) => getSectorLinesFor(meeting.data!, signal),
  });
  const sectorLines = { data: lines.data?.lines ?? null, year: lines.data?.year ?? null };
  return { meeting, layout, sectorLines, current };
}
