/** Official historical light-arrow geometry. Never branch on theme or display mode.
 * Coordinates preserved from the pre-existing AuditComplianceBoard at
 * cea7fc9e2d0028075e30b641daaf6283f7190745; calculations are NOT restored. */
export const auditArrowViewBox = '0 0 1500 500';
export const auditArrowReference = [
  {
    "key": "AVV-OPP",
    "points": "35,110 175,110 215,250 70,250",
    "x": 122,
    "y": 170,
    "width": 120
  },
  {
    "key": "AVV-CTR",
    "points": "70,250 215,250 175,390 35,390",
    "x": 122,
    "y": 310,
    "width": 110
  },
  {
    "key": "AVV-REP",
    "points": "175,110 315,110 355,250 215,250",
    "x": 265,
    "y": 170,
    "width": 120
  },
  {
    "key": "AVV-PRO",
    "points": "215,250 355,250 315,390 175,390",
    "x": 265,
    "y": 310,
    "width": 120
  },
  {
    "key": "A",
    "points": "355,140 465,140 490,250 380,250",
    "x": 422,
    "y": 190,
    "width": 84
  },
  {
    "key": "B",
    "points": "380,250 490,250 465,360 355,360",
    "x": 422,
    "y": 305,
    "width": 88
  },
  {
    "key": "C",
    "points": "465,140 575,140 600,250 490,250",
    "x": 532,
    "y": 190,
    "width": 86
  },
  {
    "key": "D",
    "points": "490,250 600,250 575,360 465,360",
    "x": 532,
    "y": 305,
    "width": 90
  },
  {
    "key": "E",
    "points": "575,140 685,140 710,250 600,250",
    "x": 642,
    "y": 190,
    "width": 88
  },
  {
    "key": "F",
    "points": "600,250 710,250 685,360 575,360",
    "x": 642,
    "y": 305,
    "width": 90
  },
  {
    "key": "G",
    "points": "685,140 795,140 820,250 710,250",
    "x": 752,
    "y": 190,
    "width": 88
  },
  {
    "key": "H",
    "points": "710,250 820,250 795,360 685,360",
    "x": 752,
    "y": 305,
    "width": 92
  },
  {
    "key": "I",
    "points": "795,140 905,140 930,250 820,250",
    "x": 862,
    "y": 190,
    "width": 88
  },
  {
    "key": "J",
    "points": "820,250 930,250 905,360 795,360",
    "x": 862,
    "y": 305,
    "width": 92
  },
  {
    "key": "K",
    "points": "905,140 1015,140 1040,250 930,250",
    "x": 972,
    "y": 190,
    "width": 88
  },
  {
    "key": "L",
    "points": "930,250 1040,250 1015,360 905,360",
    "x": 972,
    "y": 305,
    "width": 94
  },
  {
    "key": "M",
    "points": "1015,75 1200,150 1200,200 1040,200",
    "x": 1112,
    "y": 145,
    "width": 90
  },
  {
    "key": "N",
    "points": "1040,200 1200,200 1200,250 1040,250",
    "x": 1120,
    "y": 223,
    "width": 90
  },
  {
    "key": "O",
    "points": "1040,250 1200,250 1200,300 1040,300",
    "x": 1120,
    "y": 273,
    "width": 110
  },
  {
    "key": "P",
    "points": "1040,300 1200,300 1200,350 1015,425",
    "x": 1110,
    "y": 342,
    "width": 110
  },
  {
    "key": "Q",
    "points": "1200,150 1465,250 1200,250",
    "x": 1292,
    "y": 207,
    "width": 130
  },
  {
    "key": "R",
    "points": "1200,250 1465,250 1200,350",
    "x": 1292,
    "y": 292,
    "width": 140
  }
] as const;

export function auditArrowGeometry(keys: string[]) {
  const ordered = [...keys.filter(key => key.startsWith('AVV')), ...keys.filter(key => !key.startsWith('AVV'))];
  return ordered.flatMap((key, order) => {
    const reference = auditArrowReference.find(segment => segment.key === key);
    return reference ? [{ ...reference, order, domain: key.startsWith('AVV') ? 'avv' : 'delivery' }] : [];
  });
}

export function hrAuditArrowGeometry(keys: string[]) {
  const offset = 32;
  const span = 168;
  const bend = 26;
  return keys.map((key, order) => {
    const x = offset + span * order;
    const final = order === keys.length - 1;
    const points = final
      ? [`${x},156`, `${x + span},156`, '1465,250', `${x + span},344`, `${x},344`, `${x + bend},250`]
      : [`${x},156`, `${x + span},156`, `${x + span + bend},250`, `${x + span},344`, `${x},344`, `${x + bend},250`];
    return { key, order, points: points.join(' '), x: x + span / 2 + 11, y: 244, width: 140, domain: 'hr' };
  });
}
