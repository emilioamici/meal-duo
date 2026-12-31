// Genera src/components/icons.tsx con le sole icone Material Symbols (Rounded) usate dall'app, piene e vuote.
// Uso: npm run symbols. Per aggiungerne una: nome del componente e nome del simbolo (fonts.google.com/icons) in ICONS.
import { readFileSync, writeFileSync } from 'node:fs'

const ICONS = {
  Alarm: 'alarm', Warning: 'warning', Nutrition: 'nutrition', Notifications: 'notifications', CalendarMonth: 'calendar_month', Check: 'check',
  ArrowBack: 'arrow_back', ExpandMore: 'keyboard_arrow_down', ChevronLeft: 'chevron_left', ChevronRight: 'chevron_right', Cloud: 'cloud', CloudAlert: 'cloud_alert', CloudOff: 'cloud_off',
  Cookie: 'cookie', ContentCopy: 'content_copy', BakeryDining: 'bakery_dining', Crown: 'crown', Database: 'database', Download: 'download', DataObject: 'data_object',
  TableView: 'table_view', UploadFile: 'upload_file', Folder: 'folder', FolderOpen: 'folder_open', AddHome: 'add_home', Link: 'link', Logout: 'logout', Mail: 'mail',
  Remove: 'remove', Palette: 'palette', Pill: 'pill', Add: 'add', Sync: 'sync', RestartAlt: 'restart_alt', Leaf: 'nest_eco_leaf', Search: 'search', Send: 'send',
  Settings: 'settings', VerifiedUser: 'verified_user', ShoppingBasket: 'shopping_basket', ShoppingCart: 'shopping_cart', Tune: 'tune', SoupKitchen: 'soup_kitchen',
  Celebration: 'celebration', CheckBox: 'check_box', Star: 'star', Delete: 'delete', Undo: 'undo', LinkOff: 'link_off', Upload: 'upload', HowToReg: 'how_to_reg',
  PersonRemove: 'person_remove', PersonAdd: 'person_add', Person: 'person', Group: 'group', Restaurant: 'restaurant', Close: 'close', Cancel: 'cancel', Menu: 'menu',
  MenuOpen: 'menu_open', ErrorIcon: 'error', BookmarkAdd: 'bookmark_add', ArrowUpward: 'arrow_upward', ArrowDownward: 'arrow_downward', Storefront: 'storefront', DeleteSweep: 'delete_sweep', MoreVert: 'more_vert', History: 'history',
  Info: 'info', Campaign: 'campaign', OpenInNew: 'open_in_new', Help: 'help', IosShare: 'ios_share',
}
const dir = new URL('../node_modules/@material-symbols/svg-400/rounded/', import.meta.url)
const path = (f) => readFileSync(new URL(`${f}.svg`, dir), 'utf8').match(/ d="([^"]+)"/)[1]

const lines = Object.entries(ICONS).map(([name, sym]) => {
  const a = path(sym), b = path(`${sym}-fill`)
  return `export const ${name} = icon('${a}'${a === b ? '' : `,\n  '${b}'`})`
})
writeFileSync(new URL('../src/components/icons.tsx', import.meta.url), `// GENERATO da scripts/generate_symbols.mjs (npm run symbols): non modificare a mano.
// Material Symbols Rounded di Google (licenza Apache 2.0).
export interface IconProps { size?: number; filled?: boolean; className?: string }

const icon = (outline: string, fill = outline) => function Icon({ size = 24, filled = false, className = '' }: IconProps) {
  return <svg viewBox="0 -960 960 960" width={size} height={size} fill="currentColor" aria-hidden className={\`shrink-0 \${className}\`}><path d={filled ? fill : outline} /></svg>
}

${lines.join('\n')}
`)
console.log(`${lines.length} icone in src/components/icons.tsx`)
