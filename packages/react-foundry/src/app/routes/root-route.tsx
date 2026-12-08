/// <reference types="vite/client" />

import { ThemeProvider } from '@react-foundry/style'
import {
  createRootRoute,
  Layout,
  Outlet,
  PropsPanel,
  Shelf,
  Toolbar,
  useIsChromeless,
  useMatch,
} from '@react-foundry/ui'
import { useEffect } from 'react'
import { foundryTitle } from 'virtual:react-foundry-config'

import { discoverNav } from '../nav'

export const rootRoute = createRootRoute({
  component: RootComponent,
})

function RootComponent() {
  const nav = discoverNav()

  // The active preview's controls come off the same `/$` loader data the canvas
  // renders from, so the panel and the preview always reflect one atomically
  // committed value — no split-brain between them during a pending navigation.
  // `shouldThrow: false` returns undefined on the index route, where nothing is
  // selected; selecting just the controls keeps a search-param edit from
  // re-rendering the whole shell.
  const controls = useMatch({
    from: '/$',
    shouldThrow: false,
    select: (match) => match.loaderData?.component?.controls,
  })

  // The docs thunk for those controls, fetched by the panel once the preview is
  // on screen rather than awaited by the loader.
  const docs = useMatch({
    from: '/$',
    shouldThrow: false,
    select: (match) => match.loaderData?.docs,
  })

  // Selected as a boolean, so moving between previews does not re-render the shell.
  const hasPreview = useMatch({
    from: '/$',
    shouldThrow: false,
    select: (match) => Boolean(match.loaderData?.component),
  })

  const isChromeless = useIsChromeless()

  useEffect(() => {
    document.title = foundryTitle || 'React Foundry'
  })

  // `?_chrome=false` renders the canvas alone, the size of the window. The ThemeProvider
  // stays, so the preview still gets foundry's mode and the consumer's Provider tracks it.
  if (isChromeless) {
    return (
      <ThemeProvider>
        <Layout chromeless>
          <Outlet />
        </Layout>
      </ThemeProvider>
    )
  }

  return (
    <ThemeProvider>
      <Layout>
        <Shelf nav={nav} />
        <Outlet />
        <PropsPanel controls={controls} docs={docs} />
        <Toolbar hasPreview={hasPreview ?? false} />
      </Layout>
    </ThemeProvider>
  )
}

if (import.meta.hot) {
  import.meta.hot.accept()
}
