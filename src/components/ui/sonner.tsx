
import React from "react"
import { useTheme } from "next-themes"
import { Toaster as Sonner } from "sonner"
import { CircleCheck, CircleAlert, Info, TriangleAlert, Loader2 } from "lucide-react"

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme = "light" } = useTheme()

  return (
    <Sonner
      theme={resolvedTheme as ToasterProps["theme"]}
      position="top-center"
      offset={20}
      closeButton
      className="site-notifications"
      icons={{ success: <CircleCheck className="h-5 w-5" />, error: <CircleAlert className="h-5 w-5" />, info: <Info className="h-5 w-5" />, warning: <TriangleAlert className="h-5 w-5" />, loading: <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /> }}
      toastOptions={{
        duration: 6000,
        classNames: {
          toast: "site-notification",
          title: "site-notification-title",
          description: "site-notification-description",
          actionButton: "site-notification-action",
          cancelButton: "site-notification-action",
          closeButton: "site-notification-close",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
