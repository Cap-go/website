interface MegaEntry {
  root: HTMLElement
  trigger: HTMLButtonElement
  suppressFocusReopen: boolean
}

function isNodeInside(container: HTMLElement, target: EventTarget | null): boolean {
  if (!target) return false
  if (target === container) return true
  return typeof container.contains === 'function' ? container.contains(target as Node) : false
}

export function initDesktopMegaMenus(doc: Document = document): void {
  const roots = Array.from(doc.querySelectorAll<HTMLElement>('[data-desktop-mega]'))
  const entries: MegaEntry[] = []

  for (const root of roots) {
    if (root.dataset.desktopMegaBound === 'true') continue
    const trigger = root.querySelector<HTMLButtonElement>('[data-desktop-mega-trigger]')
    if (!trigger) continue
    root.dataset.desktopMegaBound = 'true'
    trigger.setAttribute('aria-haspopup', 'true')
    if (!trigger.hasAttribute('aria-expanded')) {
      trigger.setAttribute('aria-expanded', 'false')
    }
    entries.push({ root, trigger, suppressFocusReopen: false })
  }

  if (entries.length === 0) return

  const isMenuOpen = (entry: MegaEntry): boolean => entry.root.hasAttribute('data-open') || entry.trigger.getAttribute('aria-expanded') === 'true'

  const closeMenu = (entry: MegaEntry, options: { dismiss?: boolean; restoreFocus?: boolean } = {}) => {
    const { dismiss = true, restoreFocus = false } = options
    entry.root.removeAttribute('data-open')
    if (dismiss) entry.root.setAttribute('data-dismissed', '')
    else entry.root.removeAttribute('data-dismissed')
    entry.trigger.setAttribute('aria-expanded', 'false')
    if (restoreFocus) {
      entry.suppressFocusReopen = true
      try {
        entry.trigger.focus()
      } finally {
        entry.suppressFocusReopen = false
      }
    }
  }

  const openMenu = (entry: MegaEntry, options: { explicit?: boolean } = {}) => {
    for (const other of entries) {
      if (other !== entry) closeMenu(other, { dismiss: false })
    }
    entry.root.removeAttribute('data-dismissed')
    if (options.explicit) entry.root.setAttribute('data-open', '')
    entry.trigger.setAttribute('aria-expanded', 'true')
  }

  for (const entry of entries) {
    entry.root.addEventListener('pointerenter', (event) => {
      if ((event as PointerEvent).pointerType === 'touch') return
      openMenu(entry, { explicit: false })
    })

    entry.root.addEventListener('pointerleave', (event) => {
      if ((event as PointerEvent).pointerType === 'touch') return
      entry.root.removeAttribute('data-dismissed')
      if (!entry.root.hasAttribute('data-open') && !isNodeInside(entry.root, doc.activeElement)) {
        entry.trigger.setAttribute('aria-expanded', 'false')
      }
    })

    entry.root.addEventListener('focusin', () => {
      if (entry.suppressFocusReopen) return
      openMenu(entry, { explicit: false })
    })

    entry.root.addEventListener('focusout', (event) => {
      const next = (event as FocusEvent).relatedTarget
      if (isNodeInside(entry.root, next)) return
      closeMenu(entry, { dismiss: false })
    })

    entry.trigger.addEventListener('click', () => {
      if (entry.root.hasAttribute('data-open')) {
        closeMenu(entry, { dismiss: true })
      } else {
        openMenu(entry, { explicit: true })
      }
    })
  }

  doc.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key !== 'Escape') return
    const activeEntry = entries.find((entry) => isMenuOpen(entry) || isNodeInside(entry.root, doc.activeElement))
    if (!activeEntry) return
    const hadFocusInside = isNodeInside(activeEntry.root, doc.activeElement)
    closeMenu(activeEntry, { dismiss: true, restoreFocus: hadFocusInside })
  })

  const closeOutside = (event: Event) => {
    for (const entry of entries) {
      if (!isMenuOpen(entry)) continue
      if (isNodeInside(entry.root, event.target)) continue
      closeMenu(entry, { dismiss: true })
    }
  }

  doc.addEventListener('pointerdown', closeOutside)
  doc.addEventListener('click', closeOutside)
}
