type InstallTabMode = 'web' | 'docs'

export function bindTailwindCapacitorInstallTabs(root: HTMLElement, mode: InstallTabMode) {
  if (root.dataset.tcTabsBound === 'true') return
  root.dataset.tcTabsBound = 'true'

  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tab]'))
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-panel]'))
  if (tabs.length === 0) return

  const setWebTabStyle = (btn: HTMLButtonElement, active: boolean) => {
    btn.setAttribute('aria-selected', String(active))
    btn.setAttribute('tabindex', active ? '0' : '-1')
    btn.classList.toggle('border-blue-400/40', active)
    btn.classList.toggle('text-white', active)
    btn.classList.toggle('border-white/15', !active)
    btn.classList.toggle('text-gray-300', !active)
  }

  const setDocsTabStyle = (btn: HTMLButtonElement, active: boolean) => {
    btn.classList.toggle('selected', active)
    btn.setAttribute('aria-selected', String(active))
    btn.setAttribute('tabindex', active ? '0' : '-1')
  }

  const setActive = mode === 'web' ? setWebTabStyle : setDocsTabStyle

  const activateById = (id: string) => {
    tabs.forEach((btn) => {
      setActive(btn, btn.dataset.tab === id)
    })
    panels.forEach((panel) => {
      const active = panel.dataset.panel === id
      panel.hidden = !active
      panel.classList.toggle('hidden', !active)
    })
  }

  const initialTab = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') ?? tabs[0]
  if (initialTab?.dataset.tab) {
    activateById(initialTab.dataset.tab)
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.tab
      if (!id) return
      activateById(id)
    })

    tab.addEventListener('keydown', (event) => {
      let nextIndex: number | null = null
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
      else if (event.key === 'Home') nextIndex = 0
      else if (event.key === 'End') nextIndex = tabs.length - 1
      if (nextIndex === null) return

      event.preventDefault()
      const nextTab = tabs[nextIndex]
      const id = nextTab?.dataset.tab
      if (!nextTab || !id) return
      activateById(id)
      nextTab.focus()
    })
  })
}
