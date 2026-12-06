package app.ekipa.api.profile;

import java.util.List;

/** {@code percent} is the sum of the weights of the finished items; it only depends on what is stored. */
public record ProfileCompletionResponse(int percent, List<Item> items) {
    public record Item(String key, int weight, boolean done) {
    }
}
