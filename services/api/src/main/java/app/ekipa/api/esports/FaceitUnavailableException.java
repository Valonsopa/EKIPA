package app.ekipa.api.esports;

/** FACEIT could not be asked: no API key, a timeout, an HTTP error or an unreadable answer. */
public class FaceitUnavailableException extends Exception {
    public FaceitUnavailableException(String message) {
        super(message);
    }

    public FaceitUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
