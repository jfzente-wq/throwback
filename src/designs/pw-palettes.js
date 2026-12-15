// Curated two-team color palettes for Poster War and its five iterations.
// Every pair preserves crisp contrast on paper/dark grounds and a deep overprint mix.
export const PW_PALETTES = [
  {
    name: 'Vermilion & Cobalt',
    ink: ['#F2402B', '#1E4FDB'], mix: '#32104A', pale: ['#F9C7B8', '#BFCBF1'],
    numOff: ['#F4B7A4', '#AEBDEB'], numOn: ['#E0371F', '#1A46C6'],
    night: [{ on: '#9E1F2C', off: '#260D12' }, { on: '#1B3A8F', off: '#0A1228' }], nightTok: ['#D2564A', '#6F93E6'],
    wood: [['#D4392B', '#DD5A2E'], ['#2B4DB6', '#2868AE']], woodVeil: ['#F2C6B8', '#C3D0F2'],
    cut: ['#D2412B', '#0E5560'], mute: ['#E2836E', '#48A8A4'], acc: '#F0B63A',
    swiss: ['#C8281E', '#1E3F9E'], swissDim: ['#8A1C15', '#142B66'], swissAcc: '#F2B91B',
  },
  {
    name: 'Crimson & Deep Teal',
    ink: ['#C62839', '#0E6B74'], mix: '#251332', pale: ['#F0B8BF', '#AED9DC'],
    numOff: ['#E9A8B0', '#9CCFD3'], numOn: ['#AC1F2F', '#0B5A62'],
    night: [{ on: '#8F1D2C', off: '#240B10' }, { on: '#0D555E', off: '#08181B' }], nightTok: ['#D85A69', '#4EB4BE'],
    wood: [['#B92334', '#D1454A'], ['#0E5E67', '#197D84']], woodVeil: ['#EDB8BF', '#B1DADC'],
    cut: ['#C62839', '#0E5560'], mute: ['#DF7C86', '#4AA3AB'], acc: '#F0B63A',
    swiss: ['#BA1F31', '#0C5D66'], swissDim: ['#7F1320', '#083F46'], swissAcc: '#E8B024',
  },
  {
    name: 'Terracotta & Indigo',
    ink: ['#C94A29', '#2E2B7A'], mix: '#291636', pale: ['#F1C2B4', '#C0BEE5'],
    numOff: ['#EAB3A2', '#B0AEDE'], numOn: ['#B33D1E', '#242168'],
    night: [{ on: '#94351C', off: '#24110B' }, { on: '#272366', off: '#0E0D22' }], nightTok: ['#DF7456', '#7B77D1'],
    wood: [['#BD4222', '#D46238'], ['#28246E', '#403B91']], woodVeil: ['#EFC2B5', '#C2C0E4'],
    cut: ['#C24525', '#28256C'], mute: ['#DC846C', '#6A67AE'], acc: '#E8AE38',
    swiss: ['#BC3D1D', '#25216D'], swissDim: ['#822812', '#17154B'], swissAcc: '#EDB525',
  },
  {
    name: 'Coral & Forest',
    ink: ['#D94436', '#1B5E42'], mix: '#261E24', pale: ['#F5BEB8', '#B4D6C6'],
    numOff: ['#EFAEA7', '#A2CCB9'], numOn: ['#C23629', '#144D35'],
    night: [{ on: '#9C2D24', off: '#240E0C' }, { on: '#154A33', off: '#091811' }], nightTok: ['#E36F63', '#52AD83'],
    wood: [['#CC3C2E', '#DF5E46'], ['#175239', '#24704F']], woodVeil: ['#F3BEB8', '#B6D6C7'],
    cut: ['#CF3E30', '#16543A'], mute: ['#E28176', '#569D7E'], acc: '#F0B63A',
    swiss: ['#C73426', '#145036'], swissDim: ['#8A2117', '#0C3624'], swissAcc: '#F0B826',
  },
  {
    name: 'Magenta & Navy',
    ink: ['#B8256A', '#18367A'], mix: '#28103D', pale: ['#ECB8D1', '#BAC9EB'],
    numOff: ['#E4A6C5', '#A9BCE6'], numOn: ['#9F1B59', '#122B64'],
    night: [{ on: '#87194D', off: '#210A16' }, { on: '#142B63', off: '#091124' }], nightTok: ['#D65C95', '#6488DC'],
    wood: [['#AE2062', '#C93A7D'], ['#16306E', '#254C99']], woodVeil: ['#EAB8CF', '#BCCAEB'],
    cut: ['#B32266', '#163372'], mute: ['#D675A3', '#5E7BBF'], acc: '#F0BA3E',
    swiss: ['#A81D5E', '#152F6C'], swissDim: ['#73113F', '#0D1E49'], swissAcc: '#EDB726',
  },
  {
    name: 'Ochre & Plum',
    ink: ['#B85D14', '#5A226B'], mix: '#2B142C', pale: ['#F0CAAB', '#D4BBE0'],
    numOff: ['#E7BB97', '#C7A9D6'], numOn: ['#9F4D0D', '#4A1959'],
    night: [{ on: '#8C440D', off: '#221208' }, { on: '#4B1B59', off: '#180A1D' }], nightTok: ['#DB8A46', '#A76BB8'],
    wood: [['#AD530E', '#C97024'], ['#511D61', '#6E3180']], woodVeil: ['#EEC9AB', '#D4BCDE'],
    cut: ['#B35812', '#521E62'], mute: ['#D9945E', '#9263A3'], acc: '#E8B83C',
    swiss: ['#A84E0D', '#4F1B5E'], swissDim: ['#733307', '#351040'], swissAcc: '#E5AF24',
  },
  {
    name: 'Rust & Emerald Slate',
    ink: ['#AD3A22', '#175966'], mix: '#221A26', pale: ['#E9BCAE', '#B4D4DA'],
    numOff: ['#DFAC9B', '#A1C7CF'], numOn: ['#952E18', '#114854'],
    night: [{ on: '#822916', off: '#200D0A' }, { on: '#124652', off: '#08171B' }], nightTok: ['#D36952', '#52A4B5'],
    wood: [['#A3341D', '#BD5034'], ['#144E5A', '#226C7A']], woodVeil: ['#E8BCB0', '#B5D3D9'],
    cut: ['#A8361E', '#13505C'], mute: ['#D47D6A', '#569BA8'], acc: '#EEA832',
    swiss: ['#9E2F18', '#124B57'], swissDim: ['#6B1E0E', '#0B323B'], swissAcc: '#EBA822',
  },
  {
    name: 'Scarlet & Prussian Blue',
    ink: ['#D42E2E', '#234A78'], mix: '#2A1633', pale: ['#F3BAB9', '#BCCCE0'],
    numOff: ['#ECA7A6', '#AABED8'], numOn: ['#B82222', '#1B3B63'],
    night: [{ on: '#941E1E', off: '#240B0B' }, { on: '#1B3A61', off: '#0A1320' }], nightTok: ['#DF6260', '#6B95C9'],
    wood: [['#C42626', '#DA4A3F'], ['#1F426B', '#2F5C8E']], woodVeil: ['#F1B9B8', '#BECDE0'],
    cut: ['#C72828', '#1D416B'], mute: ['#E07876', '#5E82AC'], acc: '#F0B63A',
    swiss: ['#BE2121', '#1D3E66'], swissDim: ['#821414', '#122845'], swissAcc: '#F2B824',
  },
];

/** Picks a random palette index different from `prevIdx`. */
export function pickPalette(prevIdx = -1) {
  let i = Math.floor(Math.random() * PW_PALETTES.length);
  if (PW_PALETTES.length > 1 && i === prevIdx) i = (i + 1 + Math.floor(Math.random() * (PW_PALETTES.length - 1))) % PW_PALETTES.length;
  return { idx: i, p: PW_PALETTES[i] };
}
