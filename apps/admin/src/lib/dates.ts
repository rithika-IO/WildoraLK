const dateTime = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Colombo', // the park's time, wherever the admin's laptop is
})

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))
