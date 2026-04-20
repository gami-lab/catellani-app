function createMissionStep(id, overrides) {
  return {
    id,
    status: "pending",
    stopOrder: 0,
    missionId: null,
    clientName: "",
    siteFromLabel: "",
    siteToLabel: "",
    plannedQuantityLabel: "",
    orderNumber: "",
    progressCurrent: null,
    progressTotal: null,
    specialInstructions: "",
    rawText: "",
    isBillable: false,
    ...overrides,
  };
}

function createStructuredMission(overrides) {
  return {
    title: "",
    subtitle: "",
    summary: "",
    clientName: "",
    startTime: "",
    departure: "",
    destination: "",
    loadDescription: "",
    referenceCode: "",
    steps: [],
    ...overrides,
  };
}

function createMission(id, overrides) {
  return {
    id,
    rawInstruction: "",
    driverId: "",
    driverName: "",
    trailerCode: "",
    truckCode: "",
    licensePlate: "",
    structuredMission: createStructuredMission(),
    ...overrides,
  };
}

function createRomontLechellesMission() {
  const missionId = "a0000001-0000-0000-0000-000000000001";
  const steps = [
    createMissionStep("b0000001-0001-0000-0000-000000000001", {
      missionId,
      stopOrder: 1,
      title: "Départ de Romont",
      clientName: "GONON",
      siteFromLabel: "Romont",
      siteToLabel: "Léchelles",
      plannedQuantityLabel: "solo",
      orderNumber: "07:00",
      status: "en_route",
      rawText: "GONON : 07:00 Romont p. Léchelles (solo)",
      specialInstructions: "Départ planifié à 07:00 depuis Romont en direction de Léchelles.",
      isBillable: true,
    }),
    createMissionStep("b0000001-0002-0000-0000-000000000002", {
      missionId,
      stopOrder: 2,
      title: "Livraison à Léchelles",
      clientName: "GONON",
      siteFromLabel: "Romont",
      siteToLabel: "Léchelles",
      plannedQuantityLabel: "déchargement",
      orderNumber: "07:45 estimé",
      status: "pending",
      rawText: "Décharger à Léchelles",
      specialInstructions: "Confirmer le déchargement avant de repartir au chargement.",
      isBillable: true,
    }),
    createMissionStep("b0000001-0003-0000-0000-000000000003", {
      missionId,
      stopOrder: 3,
      title: "Retour chargement GONON",
      clientName: "GONON",
      siteFromLabel: "Léchelles",
      siteToLabel: "Romont",
      plannedQuantityLabel: "rechargement",
      status: "pending",
      rawText: "Puis GONON : charger puis C09",
      specialInstructions: "Après la livraison, revenir charger chez GONON puis remise finale au C09.",
      isBillable: true,
    }),
  ];

  return createMission(missionId, {
    rawInstruction: "GONON : 07:00 Romont p. Léchelles ( solo ) puis GONON : Charger puis C09",
    driverId: "c0000001-0000-0000-0000-000000000001",
    driverName: "Nicolet",
    trailerCode: "",
    truckCode: "C04",
    licensePlate: "VD 5171",
    structuredMission: createStructuredMission({
      title: "GONON - Romont vers Léchelles",
      subtitle: "07:00 · Romont -> Léchelles · solo",
      summary: "Course solo matinale avec retour chargement GONON puis remise finale au C09.",
      clientName: "GONON",
      startTime: "07:00",
      departure: "Romont",
      destination: "Léchelles",
      loadDescription: "solo",
      referenceCode: "C09",
      steps,
    }),
  });
}

function createTavernesPayerneMission() {
  const missionId = "a0000002-0000-0000-0000-000000000002";
  const steps = [
    createMissionStep("b0000002-0001-0000-0000-000000000004", {
      missionId,
      stopOrder: 1,
      title: "Chargement HOFER à Tavernes",
      clientName: "HOFER",
      siteFromLabel: "Tavernes",
      siteToLabel: "Onnens FR",
      plannedQuantityLabel: "1 petite nacelle",
      status: "pending",
      rawText: "HOFER : Tavernes p. Onnens FR (1 petite nacelle)",
      specialInstructions: "Prendre la petite nacelle à Tavernes avant départ pour Onnens FR.",
      isBillable: true,
    }),
    createMissionStep("b0000002-0002-0000-0000-000000000005", {
      missionId,
      stopOrder: 2,
      title: "Dépose HOFER à Onnens FR",
      clientName: "HOFER",
      siteFromLabel: "Tavernes",
      siteToLabel: "Onnens FR",
      plannedQuantityLabel: "dépose matériel",
      status: "pending",
      rawText: "Livrer la petite nacelle à Onnens FR",
      specialInstructions: "Valider la dépose avant d'enchaîner sur la mission AGTAN.",
      isBillable: true,
    }),
    createMissionStep("b0000002-0003-0000-0000-000000000006", {
      missionId,
      stopOrder: 3,
      title: "Rendez-vous AGTAN à Vésenaz",
      clientName: "AGTAN",
      siteFromLabel: "Onnens FR",
      siteToLabel: "Vésenaz",
      plannedQuantityLabel: "MI12-04",
      orderNumber: "13:00",
      status: "pending",
      rawText: "AGTAN : 13:00 Vésenaz p. Payerne (MI12-04)",
      specialInstructions: "Être positionné à Vésenaz pour le créneau de 13:00.",
      isBillable: true,
    }),
    createMissionStep("b0000002-0004-0000-0000-000000000007", {
      missionId,
      stopOrder: 4,
      title: "Trajet final AGTAN vers Payerne",
      clientName: "AGTAN",
      siteFromLabel: "Vésenaz",
      siteToLabel: "Payerne",
      plannedQuantityLabel: "MI12-04",
      status: "pending",
      rawText: "Trajet final AGTAN vers Payerne",
      specialInstructions: "Confirmer l'arrivée à Payerne et la remise du matériel MI12-04.",
      isBillable: true,
    }),
  ];

  return createMission(missionId, {
    rawInstruction:
      "HOFER : Tavernes p. Onnens FR ( 1 petite nacelle ) puis AGTAN : 13:00 Vésenaz p. Payerne ( MI12-04 )",
    driverId: "c0000002-0000-0000-0000-000000000002",
    driverName: "Deriaz",
    trailerCode: "RSB",
    truckCode: "C29",
    licensePlate: "VD 7484",
    structuredMission: createStructuredMission({
      title: "HOFER / AGTAN - Tavernes, Onnens, Vésenaz, Payerne",
      subtitle: "HOFER puis AGTAN · 13:00 à Vésenaz · MI12-04",
      summary: "Petite nacelle HOFER le matin puis mission AGTAN à 13:00 entre Vésenaz et Payerne.",
      clientName: "HOFER / AGTAN",
      startTime: "13:00",
      departure: "Tavernes",
      destination: "Payerne",
      loadDescription: "1 petite nacelle puis MI12-04",
      referenceCode: "MI12-04",
      steps,
    }),
  });
}

function createOrllatiReplanMission() {
  const missionId = "a0000003-0000-0000-0000-000000000003";
  const steps = [
    createMissionStep("b0000003-0001-0000-0000-000000000008", {
      missionId,
      stopOrder: 1,
      title: "Chargement déblais à Echallens",
      clientName: "ORLLATI",
      siteFromLabel: "Echallens",
      siteToLabel: "Replan",
      plannedQuantityLabel: "rotation 1 / 7",
      orderNumber: "VD1.252094.1",
      status: "pending",
      rawText: "ORLLATI : Echallens p. Replan (VD1.252094.1 / évac déblais) 1/7",
      specialInstructions: "Première rotation sur sept pour l'évacuation des déblais.",
      isBillable: true,
    }),
    createMissionStep("b0000003-0002-0000-0000-000000000009", {
      missionId,
      stopOrder: 2,
      title: "Trajet et dépose à Replan",
      clientName: "ORLLATI",
      siteFromLabel: "Echallens",
      siteToLabel: "Replan",
      plannedQuantityLabel: "évac déblais",
      status: "pending",
      rawText: "Replan - décharger les déblais",
      specialInstructions: "Déposer les déblais à Replan et confirmer si la rotation suivante est maintenue.",
      isBillable: true,
    }),
    createMissionStep("b0000003-0003-0000-0000-000000000010", {
      missionId,
      stopOrder: 3,
      title: "Préparer la rotation suivante",
      clientName: "ORLLATI",
      siteFromLabel: "Replan",
      siteToLabel: "Echallens",
      plannedQuantityLabel: "rotation 2 / 7",
      status: "pending",
      rawText: "Préparer la rotation suivante",
      specialInstructions: "Informer le dispatch si la suite du programme change ou si un blocage apparaît.",
      isBillable: true,
    }),
  ];

  return createMission(missionId, {
    rawInstruction: "ORLLATI : Echallens p. Replan ( VD1.252094.1 / évac déblais ) 1/7",
    driverId: "c0000002-0000-0000-0000-000000000002",
    driverName: "Deriaz",
    trailerCode: "RD4",
    truckCode: "C29",
    licensePlate: "VD 7484",
    structuredMission: createStructuredMission({
      title: "ORLLATI - Echallens vers Replan",
      subtitle: "VD1.252094.1 · évacuation déblais · rotation 1/7",
      summary: "Première rotation d'évacuation déblais entre Echallens et Replan.",
      clientName: "ORLLATI",
      departure: "Echallens",
      destination: "Replan",
      loadDescription: "évac déblais",
      referenceCode: "VD1.252094.1",
      steps,
    }),
  });
}

function createBuhlerCreaMission() {
  const missionId = "a0000004-0000-0000-0000-000000000004";
  const steps = [
    createMissionStep("b0000004-0001-0000-0000-000000000011", {
      missionId,
      stopOrder: 1,
      title: "Chargement BUHLER à Marin",
      clientName: "BUHLER",
      siteFromLabel: "Marin",
      siteToLabel: "Granges",
      plannedQuantityLabel: "1x SL 0/4",
      status: "pending",
      rawText: "BUHLER : Marin (1x SL 0/4)",
      specialInstructions: "Charger le matériau BUHLER avant transfert vers Granges.",
      isBillable: true,
    }),
    createMissionStep("b0000004-0002-0000-0000-000000000012", {
      missionId,
      stopOrder: 2,
      title: "Livraison CREA à Granges",
      clientName: "CREA",
      siteFromLabel: "Marin",
      siteToLabel: "Granges",
      plannedQuantityLabel: "1x conc 4/8",
      status: "pending",
      rawText: "CREA : Granges (1x conc 4/8 de Buhler)",
      specialInstructions: "Livrer le concassé 4/8 de Buhler à Granges.",
      isBillable: true,
    }),
    createMissionStep("b0000004-0003-0000-0000-000000000013", {
      missionId,
      stopOrder: 3,
      title: "Retour au C02",
      clientName: "Interne",
      siteFromLabel: "Granges",
      siteToLabel: "C02",
      plannedQuantityLabel: "fin de chaîne",
      status: "pending",
      rawText: "Puis C02",
      specialInstructions: "Retour final au C02 une fois la livraison CREA terminée.",
      isBillable: false,
    }),
  ];

  return createMission(missionId, {
    rawInstruction: "BUHLER : Marin ( 1x SL 0/4 ) puis CREA : Granges ( 1x conc 4/8 de Buhler ) puis C02",
    driverId: "c0000003-0000-0000-0000-000000000003",
    driverName: "Pilet",
    trailerCode: "RSP",
    truckCode: "C10",
    licensePlate: "VD 5398",
    structuredMission: createStructuredMission({
      title: "BUHLER / CREA - Marin et Granges",
      subtitle: "Chargement BUHLER puis livraison CREA · retour C02",
      summary: "Enchaînement matériaux depuis Marin vers Granges, avec retour final au C02.",
      clientName: "BUHLER / CREA",
      departure: "Marin",
      destination: "Granges",
      loadDescription: "1x SL 0/4 puis 1x conc 4/8",
      referenceCode: "C02",
      steps,
    }),
  });
}

export function createDemoMissions() {
  return [
    createRomontLechellesMission(),
    createTavernesPayerneMission(),
    createOrllatiReplanMission(),
    createBuhlerCreaMission(),
  ];
}
