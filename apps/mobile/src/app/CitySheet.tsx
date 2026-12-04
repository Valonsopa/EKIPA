import { getCopy, type Locale } from "@ekipa/i18n";
import { CITY_IDS, cityName, type CityId } from "../lib/cities";
import { PickerDialog } from "../theme";

/** Home city switcher (spec 12): chosen by the user, never inferred from GPS. */
export function CitySheet({
  visible,
  locale,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  locale: Locale;
  selected: CityId | null;
  onSelect: (city: CityId) => void;
  onClose: () => void;
}) {
  const copy = getCopy(locale);
  return (
    <PickerDialog
      visible={visible}
      title={copy.cities.chooseTitle}
      body={copy.cities.chooseBody}
      options={CITY_IDS.map((id) => ({ value: id, label: cityName(locale, id) }))}
      selected={selected}
      onSelect={onSelect}
      onClose={onClose}
      closeLabel={copy.close}
      testID="city-sheet"
    />
  );
}
