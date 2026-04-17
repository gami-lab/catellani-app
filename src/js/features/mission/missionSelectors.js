export function getMissions(state) {
  return state?.missions || [];
}

export function getMissionById(missions, missionId) {
  return (missions || []).find((mission) => mission.id === missionId) || null;
}

export function getActiveMission(state) {
  const missions = getMissions(state);
  return getMissionById(missions, state?.activeMissionId) || missions[0] || null;
}

export function getMissionStructure(mission) {
  return mission?.structuredMission || null;
}

export function getMissionTitle(mission) {
  return getMissionStructure(mission)?.title || mission?.rawInstruction || "Mission";
}

export function getMissionSubtitle(mission) {
  const structuredMission = getMissionStructure(mission);
  return structuredMission?.subtitle || structuredMission?.summary || "";
}

export function getMissionStops(mission) {
  return getMissionStructure(mission)?.steps || [];
}

export function findMissionStop(mission, missionStopId) {
  return getMissionStops(mission).find((missionStop) => missionStop.id === missionStopId) || null;
}

export function getMissionStopOptions(mission) {
  return getMissionStops(mission).map((missionStop) => ({
    missionStopId: missionStop.id,
    label: `${missionStop.stopOrder}. ${missionStop.title}`,
  }));
}

export function getNextMissionStop(mission, currentMissionStopId) {
  const missionStops = getMissionStopOptions(mission);
  const currentIndex = missionStops.findIndex((item) => item.missionStopId === currentMissionStopId);

  if (currentIndex === -1 || !missionStops.length) {
    return missionStops[0] || null;
  }

  return missionStops[(currentIndex + 1) % missionStops.length];
}

export function getSelectedContext(state) {
  const mission = getActiveMission(state);
  const missionStop = findMissionStop(mission, state.selectedMissionStopId) || getMissionStops(mission)[0] || null;

  return {
    mission,
    missionStop,
  };
}

export function buildMissionStats(mission) {
  const missionStops = getMissionStops(mission);
  const completed = missionStops.filter((missionStop) => missionStop.status === "done").length;

  return {
    totalStops: missionStops.length,
    completedStops: completed,
    remainingStops: missionStops.length - completed,
  };
}
