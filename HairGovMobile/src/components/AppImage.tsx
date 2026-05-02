import React, { useState } from 'react';
import { Image, ImageProps, ImageStyle, StyleProp } from 'react-native';

const LOGO = require('../../assets/logo.png');

interface AppImageProps extends Omit<ImageProps, 'source'> {
  uri?: string | null;
  style?: StyleProp<ImageStyle>;
}

export const AppImage: React.FC<AppImageProps> = ({ uri, style, resizeMode = 'cover', ...rest }) => {
  const [failed, setFailed] = useState(false);

  if (!uri || failed) {
    return (
      <Image
        source={LOGO}
        style={style}
        resizeMode="contain"
        {...rest}
      />
    );
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
      {...rest}
    />
  );
};
