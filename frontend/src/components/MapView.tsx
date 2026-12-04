import Box from '@mui/material/Box'
import { useEffect, useRef } from 'react'
import { MapController } from '../map/MapController'

interface Props {
  onReady: (c: MapController) => void
  onSelectRoute: (id: string) => void
}

export function MapView({ onReady, onSelectRoute }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const selectRef = useRef(onSelectRoute)
  useEffect(() => {
    selectRef.current = onSelectRoute
  }, [onSelectRoute])

  useEffect(() => {
    const c = new MapController(ref.current!, { onSelectRoute: (id) => selectRef.current(id) })
    onReady(c)
    const ro = new ResizeObserver(() => c.resize())
    ro.observe(ref.current!)
    return () => {
      ro.disconnect()
      c.destroy()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <Box ref={ref} sx={{ position: 'absolute', inset: 0 }} aria-label="Route map" role="region" />
}
