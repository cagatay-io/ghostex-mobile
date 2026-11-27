Pod::Spec.new do |s|
  s.name           = 'GhostexPush'
  s.version        = '1.0.0'
  s.summary        = 'Ghostex notifications through Apple Push Notification service for iOS'
  s.description    = 'Expo local module for the notification permission, the APNs device token, local notifications, taps, ' \
                     'foreground presentation and background pushes; the notification service extension that decrypts ' \
                     'alert text is in Extension/, added to the app by plugins/withPushNotifications.js.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.license        = { :type => 'GPL-3.0' }
  s.platforms      = {
    :ios => '16.4'
  }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  # The app side only. Extension/ is compiled by the notification service extension target.
  s.source_files = ['*.swift']
  s.frameworks = 'UserNotifications'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }
end
