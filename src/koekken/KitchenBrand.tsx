import './KitchenBrand.css'

/** Placér i appens eksisterende hjemlink med et tilgængeligt navn. */
export function KitchenBrand({dark, base}: {dark: boolean, base?: string}) {
  const root = base ?? ((import.meta as ImportMeta & {env?: {BASE_URL?: string}}).env?.BASE_URL ?? './')
  const src = (file: string) => root + 'brand/' + file + (dark ? '-inverse' : '') + '.svg'
  return <picture className="mk-brand" aria-hidden="true">
    <source media="(max-width: 365px)" srcSet={src('mark')} />
    <img alt="" width={542} height={128} src={src('mit-koekken')} />
  </picture>
}
