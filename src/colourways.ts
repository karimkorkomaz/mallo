// Three flavours, built only from the brand palette: marshmallow, galactic violet, bubblegum.
// Keys under `mats` are material names exported from Blender.
export type Colourway = {
  id: string
  name: string
  note: string
  bg: string
  fg: string
  swatch: [string, string, string]
  mats: Record<'Body' | 'Fabric' | 'Cap' | 'Ring' | 'Accent', string>
}

export const COLOURWAYS: Colourway[] = [
  {
    id: 'marshmallow',
    name: 'Marshmallow',
    note: 'Soft white lacquer, bubblegum knit, violet cap.',
    bg: '#FBF6F3',
    fg: '#2E1760',
    swatch: ['#F7EFEF', '#F4A3C6', '#4B2A9E'],
    mats: { Body: '#F7EFEF', Fabric: '#F4A3C6', Cap: '#4B2A9E', Ring: '#FF6FAE', Accent: '#2E1760' },
  },
  {
    id: 'bubblegum',
    name: 'Bubblegum',
    note: 'Pink lacquer, marshmallow knit, pearl cap.',
    bg: '#FFE4F0',
    fg: '#2E1760',
    swatch: ['#FF9CC9', '#FFF3F7', '#6A3FD6'],
    mats: { Body: '#FF9CC9', Fabric: '#FFF3F7', Cap: '#E9E4F2', Ring: '#6A3FD6', Accent: '#6A3FD6' },
  },
  {
    id: 'galactic',
    name: 'Galactic',
    note: 'Deep violet lacquer, lilac knit, pink cap.',
    bg: '#ECE5FF',
    fg: '#2E1760',
    swatch: ['#3A1F7A', '#C9B8FF', '#FF8AC4'],
    mats: { Body: '#3A1F7A', Fabric: '#C9B8FF', Cap: '#FF8AC4', Ring: '#FFD3E8', Accent: '#FF8AC4' },
  },
]
